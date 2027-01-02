import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { TelegramChannelKind } from "@streamvault/shared";
import { Api } from "teleproto";
import { CustomFile } from "teleproto/client/uploads";
import { basename } from "node:path";
import { Repository } from "typeorm";
import { Folder } from "../files/folder.entity";
import { MediaIndexService } from "./media-index.service";
import { TelegramChannel } from "./telegram-channel.entity";
import { ScanImportDto } from "./telegram-import.dto";
import { mediaFromMessage } from "./telegram-media";
import { TelegramService } from "./telegram.service";

@Injectable()
export class TelegramImportService {
  constructor(
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(MediaIndexService) private readonly index: MediaIndexService,
    @InjectRepository(TelegramChannel)
    private readonly channels: Repository<TelegramChannel>,
    @InjectRepository(Folder) private readonly folders: Repository<Folder>,
  ) {}

  async resolveSource(source: string): Promise<Api.Channel | Api.Chat> {
    const client = await this.telegram.getMtprotoClient();
    const inviteHash =
      /^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:\+|joinchat\/)([A-Za-z0-9_-]+)(?:\/.*)?$/.exec(
        source.trim(),
      )?.[1];
    if (inviteHash) {
      const invite = await this.telegram.retry(() =>
        client.invoke(new Api.messages.CheckChatInvite({ hash: inviteHash })),
      );
      if (
        invite instanceof Api.ChatInviteAlready &&
        (invite.chat instanceof Api.Channel || invite.chat instanceof Api.Chat)
      )
        return invite.chat;
      throw new BadRequestException(
        "Join the source chat with the MTProto account first",
      );
    }
    try {
      const entity = await this.telegram.retry(() =>
        client.getEntity(source.trim()),
      );
      if (entity instanceof Api.Channel || entity instanceof Api.Chat)
        return entity;
    } catch {
      if (/^-?\d+$/.test(source.trim())) {
        const normalized = source.trim().replace(/^-100/, "");
        const dialogs = await this.telegram.retry(() =>
          client.getDialogs({ limit: 500 }),
        );
        const found = dialogs.find(
          (dialog) =>
            (dialog.entity instanceof Api.Channel ||
              dialog.entity instanceof Api.Chat) &&
            dialog.entity.id.toString() === normalized,
        );
        if (
          found?.entity instanceof Api.Channel ||
          found?.entity instanceof Api.Chat
        )
          return found.entity;
      }
      throw new BadRequestException(
        "Source is unavailable; join it with the MTProto account first",
      );
    }
    throw new BadRequestException("Source must be a channel or group");
  }

  async ensureSource(entity: Api.Channel | Api.Chat): Promise<TelegramChannel> {
    const telegramChannelId = entity.id.toString();
    const existing = await this.channels.findOneBy({ telegramChannelId });
    if (existing) return existing;
    return this.channels.save(
      this.channels.create({
        telegramChannelId,
        accessHash:
          entity instanceof Api.Channel
            ? (entity.accessHash?.toString() ?? null)
            : null,
        title: entity.title,
        usedBytes: "0",
        isActive: true,
        kind: TelegramChannelKind.Source,
      }),
    );
  }

  async uploadToChat(chatId: string, path: string, name: string, size: number, keepOriginal: boolean, topicId?: number | null) {
    const entity = await this.resolveSource(chatId);
    if (topicId && !(entity instanceof Api.Channel && entity.forum))
      throw new BadRequestException("A topic can only be selected for a forum group");
    const client = await this.telegram.getMtprotoClient();
    const message = await this.telegram.retry(() => client.sendFile(entity, {
      file: new CustomFile(basename(name), size, path),
      forceDocument: keepOriginal,
      replyTo: topicId ?? undefined,
      topMsgId: topicId ?? undefined,
    }));
    if (topicId) {
      const stored = (await this.telegram.retry(() => client.getMessages(entity, { ids: message.id })))[0];
      const reply = stored instanceof Api.Message ? stored.replyTo : undefined;
      if (!(reply instanceof Api.MessageReplyHeader) ||
        (reply.replyToTopId !== topicId && reply.replyToMsgId !== topicId)) {
        await this.telegram.retry(() => client.deleteMessages(entity, [message.id], { revoke: true }));
        throw new BadRequestException("Telegram placed the upload outside the album topic");
      }
    }
    return { channel: await this.ensureSource(entity), messageId: message.id, media: mediaFromMessage(message) };
  }

  async requireFolder(folderId: string | null | undefined): Promise<void> {
    if (folderId && !(await this.folders.existsBy({ id: folderId })))
      throw new NotFoundException("Folder not found");
  }

  async scan(dto: ScanImportDto) {
    const client = await this.telegram.getMtprotoClient();
    const source = await this.resolveSource(dto.source);
    const items = [];
    let cursor: number | null = null;
    let scanned = 0;
    for await (const message of client.iterMessages(source, {
      offsetId: dto.cursor ?? 0,
      limit: Math.min(dto.limit * 5, 500),
    })) {
      if (!(message instanceof Api.Message)) continue;
      cursor = message.id;
      scanned++;
      const media = mediaFromMessage(message);
      if (
        !media ||
        (dto.type && media.type !== dto.type) ||
        (dto.minSize !== undefined && media.size < dto.minSize)
      )
        continue;
      const date = new Date(message.date * 1000);
      if (dto.fromDate && date < new Date(dto.fromDate)) continue;
      if (dto.toDate && date > new Date(dto.toDate)) continue;
      items.push({
        messageId: message.id,
        ...media,
        date: date.toISOString(),
        alreadyImported: await this.index.alreadyImported(media.uniqueId),
      });
      if (items.length >= dto.limit) break;
    }
    return {
      source: { id: source.id.toString(), title: source.title },
      items,
      nextCursor: scanned ? cursor : null,
    };
  }

  async thumbnail(
    sourceName: string,
    messageId: number,
  ): Promise<Buffer | null> {
    const client = await this.telegram.getMtprotoClient();
    const source = await this.resolveSource(sourceName);
    const messages = await this.telegram.retry(() =>
      client.getMessages(source, { ids: messageId }),
    );
    const message = messages[0];
    if (!(message instanceof Api.Message) || !mediaFromMessage(message))
      return null;
    const media = message.media;
    if (
      !(media instanceof Api.MessageMediaPhoto) &&
      !(media instanceof Api.MessageMediaDocument)
    )
      return null;
    const downloaded = await this.telegram.retry(() =>
      client.downloadMedia(media, { thumb: 0 }),
    );
    return Buffer.isBuffer(downloaded) && downloaded.length <= 2 * 1024 * 1024
      ? downloaded
      : null;
  }
}
