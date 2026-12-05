import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
  ForbiddenException,
} from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import { ConfigService } from "@nestjs/config";
import { FileSource } from "@streamvault/shared";
import { Bot, Context } from "grammy";
import { MediaIndexService, TelegramMedia } from "./media-index.service";
import { TelegramLinkService } from "./telegram-link.service";
import { TelegramService } from "./telegram.service";

interface AlbumSummary {
  added: number;
  duplicate: number;
  timer?: ReturnType<typeof setTimeout>;
}

@Injectable()
export class TelegramBotService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramBotService.name);
  private readonly bot?: Bot;
  private readonly albums = new Map<string, AlbumSummary>();
  private botUserId?: string;

  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(TelegramLinkService) private readonly links: TelegramLinkService,
    @Inject(MediaIndexService) private readonly index: MediaIndexService,
    @Inject(TelegramService) private readonly telegram: TelegramService,
  ) {
    const token = this.config.get<string>("TELEGRAM_BOT_TOKEN");
    if (token) {
      this.bot = new Bot(token);
      this.configureHandlers(this.bot);
    }
  }

  async onModuleInit(): Promise<void> {
    if (!this.bot || this.config.get<string>("NODE_ENV") === "test") return;
    if (this.config.get<string>("NODE_ENV") === "production") {
      const url = this.config.get<string>("TELEGRAM_WEBHOOK_URL");
      const secret = this.config.get<string>("TELEGRAM_WEBHOOK_SECRET");
      if (!url || !secret)
        throw new ServiceUnavailableException(
          "Telegram webhook configuration is missing",
        );
      await this.bot.api.setWebhook(url, { secret_token: secret });
    } else {
      void this.bot
        .start()
        .catch(() => this.logger.error("Telegram bot polling stopped"));
    }
  }

  async onModuleDestroy(): Promise<void> {
    for (const summary of this.albums.values())
      if (summary.timer) clearTimeout(summary.timer);
    if (this.bot?.isRunning()) this.bot.stop();
  }

  async isBotSender(userId: string): Promise<boolean> {
    if (!this.bot) return false;
    if (!this.botUserId) {
      try {
        this.botUserId = String((await this.bot.api.getMe()).id);
      } catch {
        return false;
      }
    }
    return this.botUserId === userId;
  }

  async handleWebhook(
    update: Parameters<Bot["handleUpdate"]>[0],
    secret: string | undefined,
  ): Promise<void> {
    if (this.config.get<string>("NODE_ENV") !== "production" || !this.bot) {
      throw new ServiceUnavailableException("Telegram webhook is inactive");
    }
    const expected = this.config.get<string>("TELEGRAM_WEBHOOK_SECRET");
    if (
      !secret ||
      !expected ||
      Buffer.byteLength(secret) !== Buffer.byteLength(expected) ||
      !timingSafeEqual(Buffer.from(secret), Buffer.from(expected))
    ) {
      throw new ForbiddenException("Telegram webhook authentication failed");
    }
    await this.bot.handleUpdate(update);
  }

  private configureHandlers(bot: Bot): void {
    bot.command("link", async (ctx) => {
      if (ctx.chat.type !== "private" || !ctx.from) return;
      try {
        await this.links.consumeCode(
          String(ctx.match).trim(),
          String(ctx.from.id),
        );
        await ctx.reply(
          "Telegram account linked. Send a video or photo to import it.",
        );
      } catch {
        await ctx.reply("That link code is invalid, expired, or already used.");
      }
    });
    bot.on("message", async (ctx) => {
      if (!ctx.from || !ctx.message || ctx.message.text?.startsWith("/link"))
        return;
      const link = await this.links.findUser(String(ctx.from.id));
      if (!link) {
        await ctx.reply("Link your account first with /link <code>.");
        return;
      }
      const media = this.extractMedia(ctx);
      if (!media) return;
      try {
        if (!media.size && media.fileId) {
          const info = await ctx.api.getFile(media.fileId);
          media.size = info.file_size ?? 0;
        }
        const result = await this.processForward(
          link.userId,
          String(ctx.chat.id),
          ctx.message.message_id,
          media,
          (storageChatId) =>
            ctx.api
              .copyMessage(storageChatId, ctx.chat.id, ctx.message.message_id)
              .then((copied) => copied.message_id),
          (storageChatId, copiedId) =>
            ctx.api
              .deleteMessage(storageChatId, copiedId)
              .then(() => undefined),
        );
        await this.respond(ctx, result === "saved");
      } catch {
        this.logger.error("Telegram media copy failed");
        await ctx.reply("Could not import this media. Please try again.");
      }
    });
  }

  async processForward(
    userId: string,
    originalChatId: string,
    originalMessageId: number,
    media: TelegramMedia,
    copy: (storageChatId: string) => Promise<number>,
    removeCopy: (storageChatId: string, messageId: number) => Promise<void>,
  ): Promise<"saved" | "duplicate"> {
    const channel = await this.telegram.pickChannel(media.size || 1);
    if (await this.index.findDuplicate(channel.id, media.uniqueId))
      return "duplicate";
    const copiedId = await copy(channel.telegramChannelId);
    this.telegram.markSystemMessage(channel.id, copiedId);
    const fromMtproto = this.telegram.hasMtprotoCredentials()
      ? await this.telegram.readMedia(channel.id, copiedId).catch(() => null)
      : null;
    const result = await this.index.saveMedia({
      channelId: channel.id,
      messageId: copiedId,
      media: fromMtproto
        ? {
            ...media,
            ...fromMtproto,
            uniqueId: media.uniqueId,
            fileId: media.fileId,
          }
        : media,
      source: FileSource.Forward,
      ownerId: userId,
      originalChatId,
      originalMessageId,
    });
    if (result.duplicate) await removeCopy(channel.telegramChannelId, copiedId);
    return result.duplicate ? "duplicate" : "saved";
  }

  private extractMedia(ctx: Context): TelegramMedia | null {
    const message = ctx.message;
    if (!message) return null;
    if (message.video)
      return {
        type: "video",
        fileName: message.video.file_name ?? `video-${message.message_id}.mp4`,
        size: message.video.file_size ?? 0,
        mime: message.video.mime_type ?? "video/mp4",
        uniqueId: message.video.file_unique_id,
        fileId: message.video.file_id,
        durationSec: message.video.duration,
        width: message.video.width,
        height: message.video.height,
        caption: message.caption,
      };
    if (message.document?.mime_type?.startsWith("video/"))
      return {
        type: "video",
        fileName: message.document.file_name ?? `video-${message.message_id}`,
        size: message.document.file_size ?? 0,
        mime: message.document.mime_type,
        uniqueId: message.document.file_unique_id,
        fileId: message.document.file_id,
        caption: message.caption,
      };
    if (message.photo?.length) {
      const photo = message.photo.at(-1);
      if (!photo) return null;
      return {
        type: "image",
        fileName: `photo-${message.message_id}.jpg`,
        size: photo.file_size ?? 0,
        mime: "image/jpeg",
        uniqueId: photo.file_unique_id,
        fileId: photo.file_id,
        width: photo.width,
        height: photo.height,
        caption: message.caption,
      };
    }
    return null;
  }

  private async respond(ctx: Context, added: boolean): Promise<void> {
    const message = ctx.message;
    if (!message || !ctx.chat) return;
    if (!message.media_group_id) {
      await ctx.reply(added ? "Saved to Inbox." : "Already imported.");
      return;
    }
    const key = `${ctx.chat.id}:${message.media_group_id}`;
    this.recordAlbum(key, added, (text) =>
      ctx.reply(text).then(() => undefined),
    );
  }

  recordAlbum(
    key: string,
    added: boolean,
    reply: (text: string) => Promise<void>,
  ): void {
    const existing = this.albums.get(key);
    if (existing) {
      existing.added += Number(added);
      existing.duplicate += Number(!added);
      if (existing.timer) clearTimeout(existing.timer);
      existing.timer = this.scheduleSummary(key, reply, existing);
    } else {
      const summary: AlbumSummary = {
        added: Number(added),
        duplicate: Number(!added),
      };
      summary.timer = this.scheduleSummary(key, reply, summary);
      this.albums.set(key, summary);
    }
  }

  private scheduleSummary(
    key: string,
    reply: (text: string) => Promise<void>,
    summary: AlbumSummary,
  ): ReturnType<typeof setTimeout> {
    return setTimeout(() => {
      this.albums.delete(key);
      void reply(
        `Album: ${summary.added} saved, ${summary.duplicate} already imported.`,
      ).catch(() => this.logger.error("Telegram album summary failed"));
    }, 1200);
  }
}
