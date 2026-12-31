import { createWriteStream } from "node:fs";
import { mkdir, open, truncate, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { FileStatus } from "@streamvault/shared";
import { FileEntity } from "./file.entity";
import { CreateUploadDto } from "./files.dto";
import { Folder } from "./folder.entity";
import { TransferQueue } from "./transfer.queue";
import { UploadSession, UploadStatus } from "./upload-session.entity";
import { TelegramImportService } from "../telegram/telegram-import.service";

const MAX_CHUNK_BYTES = 16 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

@Injectable()
export class UploadService {
  constructor(
    @InjectRepository(UploadSession)
    private readonly sessions: Repository<UploadSession>,
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
    @InjectRepository(Folder) private readonly folders: Repository<Folder>,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(TransferQueue) private readonly transfers: TransferQueue,
    @Inject(TelegramImportService) private readonly telegramImports: TelegramImportService,
  ) {}

  async create(dto: CreateUploadDto & { albumId?: string; destinationChatId?: string; topicId?: number; keepOriginal?: boolean }, ownerId: string) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException("Name is required");
    if (dto.mime.startsWith("image/") && (!IMAGE_MIMES.has(dto.mime) || dto.size > MAX_IMAGE_BYTES))
      throw new BadRequestException("Images must be JPEG, PNG, or WebP and at most 10 MB");
    if (dto.folderId && !(await this.folders.existsBy({ id: dto.folderId }))) {
      throw new NotFoundException("Folder not found");
    }
    if (dto.destinationChatId && !dto.albumId) throw new BadRequestException("Album destination is required");
    if (dto.topicId && !dto.destinationChatId) throw new BadRequestException("Choose a forum group for the topic");
    if (dto.destinationChatId) {
      const chat = await this.telegramImports.resolveSource(dto.destinationChatId);
      if (dto.topicId && !("forum" in chat && chat.forum)) throw new BadRequestException("Choose a forum group for the topic");
    }
    const directory = resolve(
      this.config.get<string>("UPLOAD_TMP_DIR") ??
        join(process.cwd(), ".data", "uploads"),
    );
    await mkdir(directory, { recursive: true });
    const id = randomUUID();
    const tempPath = join(directory, id);
    const handle = await open(tempPath, "wx", 0o600);
    await handle.close();
    try {
      const session = await this.sessions.save(
        this.sessions.create({
          id,
          ownerId,
          name,
          size: String(dto.size),
          mime: dto.mime,
          folderId: dto.folderId ?? null,
          albumId: dto.albumId ?? null,
          destinationChatId: dto.destinationChatId ?? null,
          topicId: dto.topicId ?? null,
          duplicateFileId: null,
          keepOriginal: dto.keepOriginal ?? true,
          receivedBytes: "0",
          tempPath,
          status: UploadStatus.Receiving,
          fileId: null,
        }),
      );
      return this.publicSession(session);
    } catch (error) {
      await unlink(tempPath).catch(() => undefined);
      throw error;
    }
  }

  async get(id: string) {
    const session = await this.sessions.findOneBy({ id });
    if (!session) throw new NotFoundException("Upload session not found");
    return this.publicSession(session);
  }

  async append(id: string, contentRange: string | undefined, stream: Readable) {
    const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(contentRange ?? "");
    if (!match)
      throw new BadRequestException(
        "Content-Range must be bytes start-end/total",
      );
    const start = Number(match[1]);
    const end = Number(match[2]);
    const total = Number(match[3]);
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      !Number.isSafeInteger(total) ||
      end < start ||
      end - start + 1 > MAX_CHUNK_BYTES
    ) {
      throw new BadRequestException("Invalid chunk range (maximum 16 MB)");
    }
    return this.sessions.manager.transaction(async (manager) => {
      const session = await manager.getRepository(UploadSession).findOne({
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      if (!session) throw new NotFoundException("Upload session not found");
      if (session.status !== UploadStatus.Receiving)
        throw new ConflictException("Upload is no longer receiving chunks");
      if (
        total !== Number(session.size) ||
        start !== Number(session.receivedBytes) ||
        end >= total
      ) {
        throw new ConflictException(
          "Chunk does not match the next upload offset",
        );
      }
      await truncate(session.tempPath, start);
      let received = 0;
      const counter = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          received += chunk.length;
          if (received > end - start + 1)
            callback(new BadRequestException("Chunk exceeds Content-Range"));
          else callback(null, chunk);
        },
      });
      try {
        await pipeline(
          stream,
          counter,
          createWriteStream(session.tempPath, { flags: "r+", start }),
        );
        if (received !== end - start + 1)
          throw new BadRequestException("Chunk is shorter than Content-Range");
        session.receivedBytes = String(end + 1);
        await manager.getRepository(UploadSession).save(session);
        return this.publicSession(session);
      } catch (error) {
        await truncate(session.tempPath, start);
        throw error;
      }
    });
  }

  async complete(id: string) {
    const file = await this.sessions.manager.transaction(async (manager) => {
      const sessions = manager.getRepository(UploadSession);
      const session = await sessions.findOne({
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      if (!session) throw new NotFoundException("Upload session not found");
      if (session.status === UploadStatus.Queued && session.fileId) {
        const existing = await manager
          .getRepository(FileEntity)
          .findOneBy({ id: session.fileId });
        if (existing) return existing;
      }
      if (
        session.status !== UploadStatus.Receiving ||
        session.receivedBytes !== session.size
      ) {
        throw new ConflictException("Upload is incomplete or already finished");
      }
      const created = await manager.getRepository(FileEntity).save(
        manager.getRepository(FileEntity).create({
          name: session.name,
          size: session.size,
          mime: session.mime,
          folderId: session.folderId,
          channelId: null,
          telegramMessageId: null,
          status: FileStatus.Uploading,
          checksum: null,
          durationSec: null,
          thumbnailFileId: null,
        }),
      );
      session.status = UploadStatus.Queued;
      session.fileId = created.id;
      await sessions.save(session);
      return created;
    });
    await this.transfers.enqueue(id);
    return file;
  }

  async cancel(id: string): Promise<void> {
    const session = await this.sessions.findOneBy({ id });
    if (!session) return;
    if (session.fileId)
      throw new ConflictException("Use file deletion for queued uploads");
    await this.sessions.delete(id);
    await unlink(session.tempPath).catch((error: unknown) => {
      if (!(
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      ))
        throw error;
    });
  }

  private publicSession(session: UploadSession) {
    return {
      id: session.id,
      name: session.name,
      size: Number(session.size),
      mime: session.mime,
      folderId: session.folderId,
      albumId: session.albumId,
      destinationChatId: session.destinationChatId,
      topicId: session.topicId,
      keepOriginal: session.keepOriginal,
      duplicateFileId: session.duplicateFileId,
      receivedBytes: Number(session.receivedBytes),
      status: session.status,
      fileId: session.fileId,
      createdAt: session.createdAt,
    };
  }
}
