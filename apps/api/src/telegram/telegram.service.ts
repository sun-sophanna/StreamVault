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
import { Api, errors, TelegramClient } from "telegram";
import { CustomFile } from "telegram/client/uploads";
import { StringSession } from "telegram/sessions";
import { Repository } from "typeorm";
import { RegisterChannelDto } from "./dto/register-channel.dto";
import { BotTelegramService } from "./bot-telegram.service";
import { TelegramChannel } from "./telegram-channel.entity";

const CHUNK_SIZE = 512 * 1024;
const MAX_RETRIES = 5;
type ProgressCallback = (uploadedBytes: number, totalBytes: number) => void;

@Injectable()
export class TelegramService implements OnModuleDestroy {
  private clientPromise?: Promise<TelegramClient>;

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
    if (!this.bot?.enabled && !dto.accessHash) {
      throw new BadRequestException(
        "Access hash is required for GramJS channels",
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
    });
    return this.channels.save(channel);
  }

  async pickChannel(sizeBytes: number): Promise<TelegramChannel> {
    this.requireSize(sizeBytes);
    if (this.bot?.enabled) return this.bot.getStorageChannel();
    const channel = await this.channels.findOne({
      where: { isActive: true },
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
  ): Promise<Readable> {
    if (this.bot?.enabled)
      return this.bot.downloadRange(channelId, messageId, start, end);
    if (
      !Number.isSafeInteger(start) ||
      start < 0 ||
      !Number.isSafeInteger(end) ||
      end < start
    ) {
      throw new BadRequestException("Invalid byte range");
    }
    const channel = await this.getChannel(channelId);
    const client = await this.getClient();
    const peer = this.peer(channel);
    const messages = await this.withRetry(() =>
      client.getMessages(peer, { ids: messageId }),
    );
    const media = messages[0]?.media;
    if (
      !(media instanceof Api.MessageMediaDocument) ||
      !(media.document instanceof Api.Document)
    ) {
      throw new NotFoundException("Telegram file not found");
    }
    const size = Number(media.document.size);
    if (end >= size)
      throw new BadRequestException("Byte range exceeds file size");
    const readChunk = (offset: number) =>
      this.withRetry(async () => {
        for await (const part of client.iterDownload({
          file: media,
          offset: bigInt(offset),
          requestSize: CHUNK_SIZE,
          chunkSize: CHUNK_SIZE,
          limit: 1,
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

  async deleteMessage(channelId: string, messageId: number): Promise<void> {
    if (this.bot?.enabled) return this.bot.deleteMessage(channelId, messageId);
    const channel = await this.getChannel(channelId);
    const client = await this.getClient();
    const peer = this.peer(channel);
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

  private async getChannel(id: string): Promise<TelegramChannel> {
    const channel = await this.channels.findOneBy({ id });
    if (!channel)
      throw new NotFoundException("Telegram channel not registered");
    return channel;
  }

  private peer(channel: TelegramChannel): Api.InputPeerChannel {
    if (!channel.accessHash)
      throw new BadRequestException(
        "Channel access hash is required for GramJS",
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
