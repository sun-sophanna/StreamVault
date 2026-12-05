import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { FileSource, TelegramChannelKind } from "@streamvault/shared";
import { Api } from "teleproto";
import { NewMessage } from "teleproto/events";
import { Repository } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { MediaIndexService } from "./media-index.service";
import { TelegramChannel } from "./telegram-channel.entity";
import { mediaFromMessage } from "./telegram-media";
import { TelegramService } from "./telegram.service";
import { TelegramBotService } from "./telegram-bot.service";

@Injectable()
export class TelegramStorageListener implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramStorageListener.name);
  private reconcileTimer?: ReturnType<typeof setInterval>;

  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(TelegramBotService) private readonly bot: TelegramBotService,
    @Inject(MediaIndexService) private readonly index: MediaIndexService,
    @InjectRepository(TelegramChannel)
    private readonly channels: Repository<TelegramChannel>,
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
  ) {}

  async onModuleInit(): Promise<void> {
    if (
      this.config.get<string>("NODE_ENV") === "test" ||
      !this.config.get<number>("TELEGRAM_API_ID") ||
      !this.config.get<string>("TELEGRAM_API_HASH") ||
      !this.config.get<string>("TELEGRAM_SESSION")
    )
      return;
    try {
      const client = await this.telegram.getMtprotoClient();
      client.addEventHandler((event) => {
        void this.onMessage(event.message).catch(() =>
          this.logger.error("Storage message indexing failed"),
        );
      }, new NewMessage({}));
      void this.reconcile().catch(() =>
        this.logger.error("Storage reconciliation failed"),
      );
      this.reconcileTimer = setInterval(() => {
        void this.reconcile().catch(() =>
          this.logger.error("Storage reconciliation failed"),
        );
      }, 10_000);
      this.reconcileTimer.unref();
    } catch {
      this.logger.warn("MTProto storage listener is unavailable");
    }
  }

  onModuleDestroy(): void {
    if (this.reconcileTimer) clearInterval(this.reconcileTimer);
  }

  private async reconcile(): Promise<void> {
    const client = await this.telegram.getMtprotoClient();
    const channels = await this.channels.findBy({
      kind: TelegramChannelKind.Storage,
      isActive: true,
    });
    for (const channel of channels) {
      const peer = await this.telegram.resolveEntity(channel);
      for await (const message of client.iterMessages(peer, { limit: 20 })) {
        if (message instanceof Api.Message)
          await this.onMessage(message, false);
      }
    }
  }

  async onMessage(message: Api.Message, waitForWriter = true): Promise<void> {
    const peer = message.peerId;
    const peerId =
      peer instanceof Api.PeerChannel
        ? peer.channelId.toString()
        : peer instanceof Api.PeerChat
          ? peer.chatId.toString()
          : null;
    if (!peerId) return;
    const media = mediaFromMessage(message);
    if (!media) return;
    const channels = await this.channels.findBy({
      kind: TelegramChannelKind.Storage,
      isActive: true,
    });
    const channel = channels.find(
      (item) => item.telegramChannelId.replace(/^-100/, "") === peerId,
    );
    if (!channel) return;
    // Allow our own upload/copy path to persist its FileEntity first.
    if (waitForWriter)
      await new Promise((resolve) => setTimeout(resolve, 1500));
    if (
      message.fromId instanceof Api.PeerUser &&
      (await this.bot.isBotSender(message.fromId.userId.toString()))
    )
      return;
    if (this.telegram.isSystemMessage(channel.id, message.id)) return;
    if (
      await this.files.existsBy({
        channelId: channel.id,
        telegramMessageId: message.id,
      })
    )
      return;
    await this.index.saveMedia({
      channelId: channel.id,
      messageId: message.id,
      media,
      source: FileSource.Forward,
      originalChatId: peerId,
      originalMessageId: message.id,
    });
  }
}
