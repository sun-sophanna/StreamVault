import { randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import bigInt from "big-integer";
import { Api, errors, TelegramClient } from "teleproto";
import { CustomFile } from "teleproto/client/uploads";
import { StringSession } from "teleproto/sessions";
import { Repository } from "typeorm";
import { RegisterChannelDto } from "./dto/register-channel.dto";
import { TelegramChannelKind } from "@streamvault/shared";
import { mediaFromMessage } from "./telegram-media";
import { TelegramMedia } from "./media-index.service";
import { BotTelegramService } from "./bot-telegram.service";
import { TelegramChannel } from "./telegram-channel.entity";

const CHUNK_SIZE = 512 * 1024;
const MAX_RETRIES = 5;
type ProgressCallback = (uploadedBytes: number, totalBytes: number) => void;

@Injectable()
export class TelegramService implements OnModuleDestroy {
  private clientPromise?: Promise<TelegramClient>;
  private readonly systemMessages = new Set<string>();
  private readonly resolvedStorage = new Map<string, Api.Channel | Api.Chat>();

  constructor(
    @InjectRepository(TelegramChannel)
    private readonly channels: Repository<TelegramChannel>,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Optional()
    @Inject(BotTelegramService)
    private readonly bot?: BotTelegramService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    if (this.clientPromise) await (await this.clientPromise).disconnect();
  }

  async registerChannel(dto: RegisterChannelDto): Promise<TelegramChannel> {
    if (
      !this.bot?.enabled &&
      !dto.accessHash &&
      dto.kind !== TelegramChannelKind.Source
    ) {
      throw new BadRequestException(
        "Access hash is required for Teleproto channels",
      );
    }
    const existing = await this.channels.findOneBy({
      telegramChannelId: dto.telegramChannelId,
    });
    if (existing) throw new ConflictException("Channel already registered");
    const channel = this.channels.create({
      ...dto,
      accessHash: dto.accessHash ?? null,
      isActive: dto.isActive ?? true,
      kind: dto.kind ?? TelegramChannelKind.Storage,
    });
    return this.channels.save(channel);
  }

  async pickChannel(sizeBytes: number): Promise<TelegramChannel> {
    this.requireSize(sizeBytes);
    if (this.bot?.enabled) return this.bot.getStorageChannel();
    const channel = await this.channels.findOne({
      where: { isActive: true, kind: TelegramChannelKind.Storage },
      order: { usedBytes: "ASC", id: "ASC" },
    });
    if (!channel) throw new NotFoundException("No active Telegram channel");
    return channel;
  }

  async uploadStream(
    channelId: string,
    readable: Readable,
    fileName: string,
    size: number,
    mime: string,
    onProgress?: ProgressCallback,
  ): Promise<number> {
    if (this.bot?.enabled)
      return this.bot.uploadStream(
        channelId,
        readable,
        fileName,
        size,
        mime,
        onProgress,
      );
    this.requireSize(size);
    if (!fileName || !mime)
      throw new BadRequestException("File name and MIME type are required");
    const channel = await this.getChannel(channelId);
    const client = await this.getClient();
    const directory = await mkdtemp(join(tmpdir(), "streamvault-upload-"));
    const path = join(directory, "upload");
    try {
      let received = 0;
      const counter = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          received += chunk.length;
          if (received > size)
            callback(new BadRequestException("Stream exceeds declared size"));
          else callback(null, chunk);
        },
      });
      await pipeline(readable, counter, createWriteStream(path));
      if (received !== size)
        throw new BadRequestException("Stream size differs from declared size");
      const name = basename(fileName);
      const file = await this.withRetry(() =>
        client.uploadFile({
          file: new CustomFile(name, size, path),
          workers: 1,
          onProgress: (fraction) =>
            onProgress?.(Math.floor(fraction * size), size),
        }),
      );
      const peer = this.peer(channel);
      const request = new Api.messages.SendMedia({
        peer,
        media: new Api.InputMediaUploadedDocument({
          file,
          mimeType: mime,
          attributes: [new Api.DocumentAttributeFilename({ fileName: name })],
          forceFile: true,
        }),
        message: "",
        randomId: bigInt(randomBytes(7).toString("hex"), 16),
      });
      const response = await this.withRetry(() => client.invoke(request));
      const message = client._getResponseMessage(request, response, peer);
      if (!(message instanceof Api.Message)) {
        throw new ServiceUnavailableException(
          "Telegram did not return an uploaded message",
        );
      }
      this.markSystemMessage(channel.id, message.id);
      await this.channels.increment({ id: channel.id }, "usedBytes", size);
      onProgress?.(size, size);
      return message.id;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  async downloadRange(
    channelId: string,
    messageId: number,
    start: number,
    end: number,
    fileId?: string | null,
    sizeHint?: number,
  ): Promise<Readable> {
    if (this.bot?.enabled && (await this.bot.hasChunks(channelId, messageId)))
      return this.bot.downloadRange(channelId, messageId, start, end);
    if (
      fileId &&
      this.bot?.enabled &&
      !this.config.get<number>("TELEGRAM_API_ID")
    )
      return this.bot.downloadFileRange(fileId, start, end);
    if (
      !Number.isSafeInteger(start) ||
      start < 0 ||
      !Number.isSafeInteger(end) ||
      end < start
    ) {
      throw new BadRequestException("Invalid byte range");
    }
    const channel = await this.getChannel(channelId);
    const client = await this.getMtprotoClient();
    const peer = await this.resolveEntity(channel);
    const messages = await this.withRetry(() =>
      client.getMessages(peer, { ids: messageId }),
    );
    const media = messages[0]?.media;
    if (
      !(media instanceof Api.MessageMediaDocument) &&
      !(media instanceof Api.MessageMediaPhoto)
    ) {
      throw new NotFoundException("Telegram file not found");
    }
    const size =
      sizeHint ??
      (media instanceof Api.MessageMediaDocument &&
      media.document instanceof Api.Document
        ? Number(media.document.size)
        : 0);
    if (end >= size)
      throw new BadRequestException("Byte range exceeds file size");
    if (media instanceof Api.MessageMediaPhoto) {
      const downloaded = await this.withRetry(() =>
        client.downloadMedia(media),
      );
      if (!Buffer.isBuffer(downloaded) || end >= downloaded.length)
        throw new ServiceUnavailableException(
          "Telegram returned a short photo",
        );
      return Readable.from([downloaded.subarray(start, end + 1)]);
    }
    const readChunk = (offset: number) =>
      this.withRetry(async () => {
        for await (const part of client.iterDownload(media, {
          offset: bigInt(offset),
          requestSize: CHUNK_SIZE,
          limit: CHUNK_SIZE,
        }))
          return part;
        throw new ServiceUnavailableException(
          "Telegram returned an empty chunk",
        );
      });
    return Readable.from(
      (async function* () {
        let emitted = 0;
        for (
          let offset = Math.floor(start / CHUNK_SIZE) * CHUNK_SIZE;
          offset <= end;
          offset += CHUNK_SIZE
        ) {
          const chunk = await readChunk(offset);
          const slice = chunk.subarray(
            Math.max(0, start - offset),
            Math.min(chunk.length, end - offset + 1),
          );
          emitted += slice.length;
          if (slice.length) yield slice;
        }
        if (emitted !== end - start + 1)
          throw new ServiceUnavailableException(
            "Telegram returned a short range",
          );
      })(),
    );
  }

  async deleteMessage(
    channelId: string,
    messageId: number,
    botFileId?: string | null,
    sizeHint?: number,
  ): Promise<void> {
    if (this.bot?.enabled && (await this.bot.hasChunks(channelId, messageId)))
      return this.bot.deleteMessage(channelId, messageId);
    if (this.bot?.enabled && (botFileId || !this.hasMtprotoCredentials()))
      return this.bot.deleteCopiedMessage(channelId, messageId, sizeHint);
    const channel = await this.getChannel(channelId);
    const client = await this.getClient();
    const peer = await this.resolveEntity(channel);
    const messages = await this.withRetry(() =>
      client.getMessages(peer, { ids: messageId }),
    );
    const media = messages[0]?.media;
    const size =
      media instanceof Api.MessageMediaDocument &&
      media.document instanceof Api.Document
        ? Number(media.document.size)
        : 0;
    await this.withRetry(() =>
      client.deleteMessages(peer, [messageId], { revoke: true }),
    );
    if (size > 0) {
      await this.channels
        .createQueryBuilder()
        .update(TelegramChannel)
        .set({ usedBytes: () => `GREATEST(0, used_bytes - ${size})` })
        .where("id = :id", { id: channel.id })
        .execute();
    }
  }

  async downloadThumbnail(
    channelId: string,
    messageId: number,
  ): Promise<Buffer | null> {
    const channel = await this.getChannel(channelId);
    const client = await this.getMtprotoClient();
    const peer = await this.resolveEntity(channel);
    const messages = await this.withRetry(() =>
      client.getMessages(peer, { ids: messageId }),
    );
    const media = messages[0]?.media;
    if (
      !(media instanceof Api.MessageMediaDocument) ||
      !(media.document instanceof Api.Document) ||
      !media.document.thumbs?.length
    )
      return null;
    const downloaded = await this.withRetry(() =>
      client.downloadMedia(media, { thumb: 0 }),
    );
    return Buffer.isBuffer(downloaded) ? downloaded : null;
  }

  private async getChannel(id: string): Promise<TelegramChannel> {
    const channel = await this.channels.findOneBy({ id });
    if (!channel)
      throw new NotFoundException("Telegram channel not registered");
    return channel;
  }

  private peer(channel: TelegramChannel): Api.InputPeerChannel {
    if (!channel.accessHash)
      throw new BadRequestException(
        "Channel access hash is required for Teleproto",
      );
    return new Api.InputPeerChannel({
      channelId: bigInt(channel.telegramChannelId),
      accessHash: bigInt(channel.accessHash),
    });
  }

  private async getClient(): Promise<TelegramClient> {
    if (!this.clientPromise)
      this.clientPromise = this.connect().catch((error: unknown) => {
        this.clientPromise = undefined;
        throw error;
      });
    return this.clientPromise;
  }

  async getMtprotoClient(): Promise<TelegramClient> {
    if (
      !this.config.get<number>("TELEGRAM_API_ID") ||
      !this.config.get<string>("TELEGRAM_API_HASH") ||
      !this.config.get<string>("TELEGRAM_SESSION")
    ) {
      throw new ServiceUnavailableException(
        "MTProto credentials are required for this operation",
      );
    }
    try {
      return await this.getClient();
    } catch {
      throw new ServiceUnavailableException(
        "MTProto connection is unavailable",
      );
    }
  }

  hasMtprotoCredentials(): boolean {
    return Boolean(
      this.config.get<number>("TELEGRAM_API_ID") &&
      this.config.get<string>("TELEGRAM_API_HASH") &&
      this.config.get<string>("TELEGRAM_SESSION"),
    );
  }

  async readMedia(
    channelId: string,
    messageId: number,
  ): Promise<TelegramMedia | null> {
    const channel = await this.getChannel(channelId);
    const client = await this.getMtprotoClient();
    const peer = await this.resolveEntity(channel);
    const messages = await this.withRetry(() =>
      client.getMessages(peer, { ids: messageId }),
    );
    const message = messages[0];
    return message instanceof Api.Message ? mediaFromMessage(message) : null;
  }

  async resolveEntity(
    channel: TelegramChannel,
  ): Promise<Api.TypeInputPeer | Api.Channel | Api.Chat> {
    const client = await this.getMtprotoClient();
    if (channel.accessHash) return this.peer(channel);
    if (channel.kind === TelegramChannelKind.Source) {
      return new Api.InputPeerChat({
        chatId: bigInt(channel.telegramChannelId),
      });
    }
    const cached = this.resolvedStorage.get(channel.id);
    if (cached) return cached;
    let entity: unknown;
    try {
      entity = await this.withRetry(() =>
        client.getEntity(channel.telegramChannelId),
      );
    } catch {
      const numericId = channel.telegramChannelId.replace(/^-100/, "");
      const dialogs = await this.withRetry(() =>
        client.getDialogs({ limit: 500 }),
      );
      const found = dialogs.find(
        (dialog) =>
          (dialog.entity instanceof Api.Channel ||
            dialog.entity instanceof Api.Chat) &&
          dialog.entity.id.toString() === numericId,
      );
      if (!found?.entity)
        throw new ServiceUnavailableException(
          "Storage channel is unavailable to the MTProto account",
        );
      entity = found.entity;
    }
    if (!(entity instanceof Api.Channel) && !(entity instanceof Api.Chat)) {
      throw new ServiceUnavailableException(
        "Storage channel is unavailable to the MTProto account",
      );
    }
    this.resolvedStorage.set(channel.id, entity);
    return entity;
  }

  retry<T>(operation: () => Promise<T>): Promise<T> {
    return this.withRetry(operation);
  }

  markSystemMessage(channelId: string, messageId: number): void {
    const key = `${channelId}:${messageId}`;
    this.systemMessages.add(key);
    setTimeout(() => this.systemMessages.delete(key), 5 * 60_000).unref();
  }

  isSystemMessage(channelId: string, messageId: number): boolean {
    return this.systemMessages.has(`${channelId}:${messageId}`);
  }

  private async connect(): Promise<TelegramClient> {
    const apiId = this.config.get<number>("TELEGRAM_API_ID");
    const apiHash = this.config.get<string>("TELEGRAM_API_HASH");
    const session = this.config.get<string>("TELEGRAM_SESSION");
    if (!apiId || !apiHash || !session) {
      throw new ServiceUnavailableException(
        "Telegram credentials are not configured",
      );
    }
    const client = new TelegramClient(
      new StringSession(session),
      apiId,
      apiHash,
      {
        connectionRetries: 5,
        floodSleepThreshold: 0,
      },
    );
    await this.withRetry(() => client.connect());
    return client;
  }

  private requireSize(size: number): void {
    if (!Number.isSafeInteger(size) || size <= 0)
      throw new BadRequestException("Invalid file size");
  }

  private async withRetry<T>(operation: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await operation();
      } catch (error) {
        const floodSeconds =
          error instanceof errors.FloodWaitError ? error.seconds : undefined;
        const code =
          error instanceof Error && "code" in error ? String(error.code) : "";
        const retryable =
          floodSeconds !== undefined ||
          [
            "ECONNRESET",
            "ETIMEDOUT",
            "EPIPE",
            "ENETUNREACH",
            "EAI_AGAIN",
          ].includes(code) ||
          error instanceof errors.TimedOutError;
        if (!retryable || attempt >= MAX_RETRIES) throw error;
        const delay =
          floodSeconds !== undefined
            ? floodSeconds * 1000
            : Math.min(500 * 2 ** attempt, 8000);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
}
