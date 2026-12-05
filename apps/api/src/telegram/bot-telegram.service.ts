import { Readable } from "node:stream";
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { TelegramChannel } from "./telegram-channel.entity";
import { TelegramChannelKind } from "@streamvault/shared";
import { TelegramFileChunk } from "./telegram-file-chunk.entity";

// Each Bot API getFile download must stay below the hosted API's 20 MB limit.
const PART_BYTES = 5 * 1024 * 1024;
type ProgressCallback = (uploadedBytes: number, totalBytes: number) => void;

interface BotResponse<T> {
  ok: boolean;
  result?: T;
  error_code?: number;
  parameters?: { retry_after?: number };
}

interface SentDocument {
  message_id: number;
  document?: { file_id: string };
}

interface BotFile {
  file_path?: string;
}

@Injectable()
export class BotTelegramService {
  constructor(
    @InjectRepository(TelegramChannel)
    private readonly channels: Repository<TelegramChannel>,
    @InjectRepository(TelegramFileChunk)
    private readonly chunks: Repository<TelegramFileChunk>,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}

  get enabled(): boolean {
    return Boolean(this.config.get<string>("TELEGRAM_BOT_TOKEN"));
  }

  async getStorageChannel(): Promise<TelegramChannel> {
    const chatId = this.config.get<string>("TELEGRAM_STORAGE_CHAT_ID");
    if (!this.enabled || !chatId) {
      throw new ServiceUnavailableException(
        "Telegram bot storage is not configured",
      );
    }
    let channel = await this.channels.findOneBy({ telegramChannelId: chatId });
    if (!channel) {
      channel = await this.channels.save(
        this.channels.create({
          telegramChannelId: chatId,
          accessHash: null,
          title: "Bot storage",
          isActive: true,
          kind: TelegramChannelKind.Storage,
        }),
      );
    }
    if (!channel.isActive || channel.kind !== TelegramChannelKind.Storage)
      throw new ServiceUnavailableException(
        "Telegram storage channel is inactive",
      );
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
    const channel = await this.getStorageChannel();
    if (channel.id !== channelId)
      throw new BadRequestException(
        "Channel is not the configured bot storage chat",
      );
    if (!Number.isSafeInteger(size) || size <= 0)
      throw new BadRequestException("Invalid file size");
    const uploaded: Array<{
      messageId: number;
      fileId: string;
      start: number;
      size: number;
    }> = [];
    let received = 0;
    try {
      for await (const part of this.parts(readable)) {
        if (received + part.length > size)
          throw new BadRequestException("Stream exceeds declared size");
        const body = new FormData();
        body.set("chat_id", channel.telegramChannelId);
        body.set(
          "document",
          new Blob([new Uint8Array(part)], { type: mime }),
          `${fileName}.part${uploaded.length}`,
        );
        const sent = await this.call<SentDocument>("sendDocument", body);
        if (!sent.document?.file_id)
          throw new ServiceUnavailableException(
            "Telegram did not return a document ID",
          );
        uploaded.push({
          messageId: sent.message_id,
          fileId: sent.document.file_id,
          start: received,
          size: part.length,
        });
        received += part.length;
        onProgress?.(received, size);
      }
      if (received !== size || uploaded.length === 0)
        throw new BadRequestException("Stream size differs from declared size");
      const first = uploaded[0];
      if (!first)
        throw new BadRequestException("Upload contains no file parts");
      const rootMessageId = first.messageId;
      await this.chunks.save(
        uploaded.map((part, partIndex) =>
          this.chunks.create({
            channelId,
            rootMessageId,
            partIndex,
            messageId: part.messageId,
            fileId: part.fileId,
            startByte: String(part.start),
            sizeBytes: part.size,
          }),
        ),
      );
      await this.channels.increment({ id: channelId }, "usedBytes", size);
      return rootMessageId;
    } catch (error) {
      for (const part of uploaded) {
        try {
          await this.removeBotMessage(
            channel.telegramChannelId,
            part.messageId,
          );
        } catch {
          /* Preserve the original error. */
        }
      }
      throw error;
    }
  }

  async downloadRange(
    channelId: string,
    messageId: number,
    start: number,
    end: number,
  ): Promise<Readable> {
    const channel = await this.getStorageChannel();
    if (channel.id !== channelId)
      throw new NotFoundException("Telegram file not found");
    const parts = await this.chunks.find({
      where: { channelId, rootMessageId: messageId },
      order: { partIndex: "ASC" },
    });
    if (!parts.length) throw new NotFoundException("Telegram file not found");
    const total = parts.reduce((sum, part) => sum + part.sizeBytes, 0);
    if (
      !Number.isSafeInteger(start) ||
      start < 0 ||
      !Number.isSafeInteger(end) ||
      end < start ||
      end >= total
    ) {
      throw new BadRequestException("Invalid byte range");
    }
    const selected = parts.filter(
      (part) =>
        Number(part.startByte) <= end &&
        Number(part.startByte) + part.sizeBytes > start,
    );
    const read = (fileId: string) => this.readFile(fileId);
    return Readable.from(
      (async function* () {
        let emitted = 0;
        for (const part of selected) {
          const bytes = await read(part.fileId);
          if (bytes.length !== part.sizeBytes)
            throw new ServiceUnavailableException(
              "Telegram returned a short file part",
            );
          const offset = Number(part.startByte);
          const slice = bytes.subarray(
            Math.max(0, start - offset),
            Math.min(bytes.length, end - offset + 1),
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

  hasChunks(channelId: string, messageId: number): Promise<boolean> {
    return this.chunks.existsBy({ channelId, rootMessageId: messageId });
  }

  async deleteCopiedMessage(
    channelId: string,
    messageId: number,
    sizeHint?: number,
  ): Promise<void> {
    const channel = await this.getStorageChannel();
    if (channel.id !== channelId)
      throw new NotFoundException("Telegram storage message not found");
    await this.removeBotMessage(channel.telegramChannelId, messageId);
    if (sizeHint && Number.isSafeInteger(sizeHint) && sizeHint > 0) {
      await this.channels
        .createQueryBuilder()
        .update(TelegramChannel)
        .set({ usedBytes: () => `GREATEST(0, used_bytes - ${sizeHint})` })
        .where("id = :id", { id: channelId })
        .execute();
    }
  }

  async downloadFileRange(
    fileId: string,
    start: number,
    end: number,
  ): Promise<Readable> {
    const bytes = await this.readFile(fileId);
    if (
      !Number.isSafeInteger(start) ||
      start < 0 ||
      !Number.isSafeInteger(end) ||
      end < start ||
      end >= bytes.length
    ) {
      throw new BadRequestException("Invalid byte range");
    }
    return Readable.from([bytes.subarray(start, end + 1)]);
  }

  async deleteMessage(channelId: string, messageId: number): Promise<void> {
    const channel = await this.getStorageChannel();
    if (channel.id !== channelId)
      throw new NotFoundException("Telegram file not found");
    const parts = await this.chunks.findBy({
      channelId,
      rootMessageId: messageId,
    });
    if (!parts.length) throw new NotFoundException("Telegram file not found");
    for (const part of parts)
      await this.removeBotMessage(channel.telegramChannelId, part.messageId);
    await this.chunks.delete({ channelId, rootMessageId: messageId });
    const size = parts.reduce((sum, part) => sum + part.sizeBytes, 0);
    await this.channels
      .createQueryBuilder()
      .update(TelegramChannel)
      .set({ usedBytes: () => `GREATEST(0, used_bytes - ${size})` })
      .where("id = :id", { id: channelId })
      .execute();
  }

  private async *parts(readable: Readable): AsyncGenerator<Buffer> {
    let pending = Buffer.alloc(0);
    for await (const value of readable) {
      let input = Buffer.isBuffer(value) ? value : Buffer.from(value);
      while (input.length > 0) {
        const take = Math.min(PART_BYTES - pending.length, input.length);
        pending = Buffer.concat([pending, input.subarray(0, take)]);
        input = input.subarray(take);
        if (pending.length === PART_BYTES) {
          yield pending;
          pending = Buffer.alloc(0);
        }
      }
    }
    if (pending.length) yield pending;
  }

  private async readFile(fileId: string): Promise<Buffer> {
    const file = await this.call<BotFile>(
      "getFile",
      new URLSearchParams({ file_id: fileId }),
    );
    if (!file.file_path || file.file_path.includes(".."))
      throw new ServiceUnavailableException(
        "Telegram file path is unavailable",
      );
    const token = this.config.getOrThrow<string>("TELEGRAM_BOT_TOKEN");
    const response = await this.request(
      `https://api.telegram.org/file/bot${token}/${file.file_path}`,
    );
    return Buffer.from(await response.arrayBuffer());
  }

  private async removeBotMessage(
    chatId: string,
    messageId: number,
  ): Promise<void> {
    const deleted = await this.call<boolean>(
      "deleteMessage",
      new URLSearchParams({ chat_id: chatId, message_id: String(messageId) }),
    );
    if (!deleted)
      throw new ServiceUnavailableException(
        "Telegram did not delete the message",
      );
  }

  private async call<T>(
    method: string,
    body: FormData | URLSearchParams,
  ): Promise<T> {
    const token = this.config.getOrThrow<string>("TELEGRAM_BOT_TOKEN");
    const response = await this.request(
      `https://api.telegram.org/bot${token}/${method}`,
      { method: "POST", body },
    );
    const data: unknown = await response.json();
    if (typeof data !== "object" || data === null || !("ok" in data)) {
      throw new ServiceUnavailableException(
        "Invalid Telegram Bot API response",
      );
    }
    const result = data as BotResponse<T>;
    if (!result.ok || result.result === undefined)
      throw new ServiceUnavailableException(
        `Telegram Bot API ${method} failed`,
      );
    return result.result;
  }

  private async request(url: string, init?: RequestInit): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(url, {
          ...init,
          signal: AbortSignal.timeout(60_000),
        });
        if (response.ok) return response;
        if (
          attempt >= 5 ||
          (response.status !== 429 && response.status < 500)
        ) {
          throw new ServiceUnavailableException(
            `Telegram request failed (${response.status})`,
          );
        }
        let retryAfter = Number(response.headers.get("retry-after"));
        if (response.status === 429 && !retryAfter) {
          const body: unknown = await response.json().catch(() => null);
          if (body && typeof body === "object" && "parameters" in body) {
            const parameters = body.parameters;
            if (
              parameters &&
              typeof parameters === "object" &&
              "retry_after" in parameters
            ) {
              retryAfter = Number(parameters.retry_after);
            }
          }
        }
        await new Promise((resolve) =>
          setTimeout(
            resolve,
            retryAfter > 0
              ? retryAfter * 1000
              : Math.min(500 * 2 ** attempt, 8000),
          ),
        );
      } catch (error) {
        if (error instanceof ServiceUnavailableException || attempt >= 5)
          throw error;
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(500 * 2 ** attempt, 8000)),
        );
      }
    }
  }
}
