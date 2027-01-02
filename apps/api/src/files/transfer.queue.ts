import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { unlink, writeFile } from "node:fs/promises";
import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ConflictException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ModuleRef } from "@nestjs/core";
import { InjectRepository } from "@nestjs/typeorm";
import { FileStatus } from "@streamvault/shared";
import { Job, Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { DataSource, Repository } from "typeorm";
import { TelegramService } from "../telegram/telegram.service";
import { VideoJobsService } from "../jobs/video-jobs.service";
import { FileEntity } from "./file.entity";
import { UploadSession, UploadStatus } from "./upload-session.entity";
import { AuditService } from "../audit/audit.service";
import { JobTrackerService } from "../jobs/job-tracker.service";
import sharp from "sharp";
import { encode } from "blurhash";
import { randomUUID } from "node:crypto";
import { TelegramImportService } from "../telegram/telegram-import.service";
import { AlbumEntity, AlbumItem } from "../albums/album.entities";
import { AlbumImageVariantsQueue } from "../albums/album-image-variants.queue";
import { TelegramSyncQueue } from "../albums/telegram-sync.queue";

interface TransferJob {
  sessionId: string;
}

@Injectable()
export class TransferQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TransferQueue.name);
  private queue!: Queue<TransferJob>;
  private worker!: Worker<TransferJob>;
  private queueConnection!: IORedis;
  private workerConnection!: IORedis;
  private readonly queueName: string;

  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @InjectRepository(UploadSession)
    private readonly sessions: Repository<UploadSession>,
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(VideoJobsService) private readonly videoJobs: VideoJobsService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(JobTrackerService) private readonly tracker: JobTrackerService,
    @Inject(TelegramImportService) private readonly imports: TelegramImportService,
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(AlbumImageVariantsQueue) private readonly variants: AlbumImageVariantsQueue,
    @Inject(ModuleRef) private readonly moduleRef: ModuleRef,
  ) {
    this.queueName = `telegram-file-transfers-${createHash("sha256")
      .update(this.config.getOrThrow<string>("DATABASE_URL"))
      .digest("hex")
      .slice(0, 16)}`;
  }

  async onModuleInit(): Promise<void> {
    const url = this.config.getOrThrow<string>("REDIS_URL");
    this.queueConnection = new IORedis(url, { maxRetriesPerRequest: null });
    this.workerConnection = new IORedis(url, { maxRetriesPerRequest: null });
    this.queue = new Queue<TransferJob>(this.queueName, {
      connection: this.queueConnection,
    });
    this.worker = new Worker<TransferJob>(
      this.queueName,
      (job) => this.process(job),
      {
        connection: this.workerConnection,
        concurrency: 2,
      },
    );
    this.worker.on("error", () =>
      this.logger.error("File transfer worker connection error"),
    );
    this.worker.on("failed", (job, error) => {
      if (job) void this.tracker.failed(this.queue, job, error, job.data.sessionId).catch(() => this.logger.error("Could not record transfer failure"));
    });
    await this.queue.waitUntilReady();
    await this.tracker.register(this.queue);
    const queued = await this.sessions.findBy({ status: UploadStatus.Queued });
    for (const session of queued) await this.enqueue(session.id);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
    if (this.workerConnection) await this.workerConnection.quit();
    if (this.queueConnection) await this.queueConnection.quit();
  }

  async enqueue(sessionId: string): Promise<void> {
    const job = await this.queue.add(
      "transfer",
      { sessionId },
      {
        jobId: sessionId,
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: { age: 86400 },
        removeOnFail: false,
      },
    );
    await this.tracker.track(this.queue, job, sessionId);
  }

  async cancel(sessionId: string): Promise<void> {
    const job = await this.queue.getJob(sessionId);
    if (!job) return;
    if (await job.isActive()) throw new ConflictException("Transfer is active");
    await job.remove();
  }

  private async process(job: Job<TransferJob>): Promise<void> {
    await job.updateProgress(0);
    const session = await this.sessions.findOneBy({ id: job.data.sessionId });
    if (!session?.fileId || session.status !== UploadStatus.Queued) return;
    const file = await this.files.findOneBy({ id: session.fileId });
    if (!file) return;
    if (file.status === FileStatus.Ready) {
      const item = await this.ensureAlbumItem(session, file);
      if (item?.kind === "image") await this.variants.enqueue(item.id).catch(() => this.logger.error("Could not queue album variants"));
      if (item && session.albumId) {
        const album = await this.db.getRepository(AlbumEntity).findOneBy({ id: session.albumId });
        if (album?.telegramSyncEnabled) {
          try { await this.moduleRef.get(TelegramSyncQueue, { strict: false }).enqueue("sync-album", album.id, session.ownerId); }
          catch { this.logger.error("Could not queue album card refresh"); }
        }
      }
      session.status = UploadStatus.Complete;
      await this.sessions.save(session);
      await unlink(session.tempPath).catch(() => undefined);
      return;
    }
    try {
      file.status = FileStatus.Processing;
      await this.files.save(file);
      await job.updateProgress(10);
      const checksum = createHash("sha256");
      let thumbnail: Buffer | null = null;
      if (file.mime.startsWith("image/")) {
        const metadata = await sharp(session.tempPath).metadata().catch(() => null);
        const actualMime = metadata?.format === "jpeg" ? "image/jpeg" : metadata?.format === "png" ? "image/png" : metadata?.format === "webp" ? "image/webp" : null;
        if (!actualMime || actualMime !== file.mime || Number(session.size) > 10 * 1024 * 1024)
          throw new Error("Unsupported image content or image exceeds 10 MB");
        // Re-encode without source metadata so EXIF GPS never reaches Telegram storage.
        const sanitized = await sharp(session.tempPath).rotate().toBuffer();
        if (sanitized.length > 10 * 1024 * 1024)
          throw new Error("Image exceeds 10 MB after metadata removal");
        await writeFile(session.tempPath, sanitized);
        file.size = String(sanitized.length);
        const pixels = await sharp(session.tempPath).resize(32, 32, { fit: "cover" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        file.metadata = { ...file.metadata, blurhash: encode(new Uint8ClampedArray(pixels.data), pixels.info.width, pixels.info.height, 4, 3) };
        const sanitizedMetadata = await sharp(sanitized).metadata();
        file.width = sanitizedMetadata.width ?? null;
        file.height = sanitizedMetadata.height ?? null;
        thumbnail = await sharp(session.tempPath).resize(480, 480, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
      }
      for await (const chunk of createReadStream(session.tempPath))
        checksum.update(chunk);
      await job.updateProgress(25);
      const digest = checksum.digest("hex");
      if (session.albumId && session.keepOriginal) {
        const duplicate = await this.db.query(`SELECT item.file_id FROM album_items item JOIN files existing ON existing.id=item.file_id
          WHERE item.album_id=$1 AND item.deleted_at IS NULL AND existing.checksum=$2 AND existing.status='ready' LIMIT 1`,
          [session.albumId, digest]) as Array<{ file_id: string }>;
        if (duplicate[0]) {
          session.fileId = duplicate[0].file_id;
          session.duplicateFileId = duplicate[0].file_id;
          session.status = UploadStatus.Complete;
          await this.sessions.save(session);
          await this.files.delete(file.id);
          await unlink(session.tempPath).catch(() => undefined);
          await job.updateProgress(100);
          return;
        }
      }
      const destination = session.destinationChatId
        ? await this.imports.uploadToChat(session.destinationChatId, session.tempPath, session.name, Number(file.size), session.keepOriginal, session.topicId)
        : null;
      const channel = destination?.channel ?? await this.telegram.pickChannel(Number(file.size));
      const messageId = destination?.messageId ?? await this.telegram.uploadStream(
        channel.id, createReadStream(session.tempPath), session.name, Number(file.size), session.mime,
      );
      await job.updateProgress(85);
      file.channelId = channel.id;
      file.telegramMessageId = messageId;
      file.checksum = session.keepOriginal ? digest : null;
      if (destination?.media) {
        file.size = String(destination.media.size);
        file.mime = destination.media.mime;
        file.width = destination.media.width ?? file.width;
        file.height = destination.media.height ?? file.height;
        file.durationSec = destination.media.durationSec ?? file.durationSec;
        file.telegramUniqueId = destination.media.uniqueId;
      }
      file.status = FileStatus.Ready;
      if (thumbnail) {
        const thumbChannel = await this.telegram.pickChannel(thumbnail.length);
        const thumbName = `${file.id}-${randomUUID()}.webp`;
        const thumbMessageId = await this.telegram.uploadStream(thumbChannel.id, Readable.from(thumbnail), thumbName, thumbnail.length, "image/webp");
        const thumb = await this.files.save(this.files.create({
          name: thumbName, size: String(thumbnail.length), mime: "image/webp", folderId: null,
          channelId: thumbChannel.id, telegramMessageId: thumbMessageId, status: FileStatus.Ready,
        }));
        file.thumbnailFileId = thumb.id;
      }
      await this.files.save(file);
      const item = await this.ensureAlbumItem(session, file);
      if (item?.kind === "image") await this.variants.enqueue(item.id).catch(() => this.logger.error("Could not queue album variants"));
      await this.audit.record(
        session.ownerId,
        "file.upload",
        "files",
        file.id,
        {
          name: file.name,
          size: file.size,
          telegramMessageId: messageId,
          channelId: channel.id,
        },
      );
      session.status = UploadStatus.Complete;
      await this.sessions.save(session);
      await unlink(session.tempPath).catch(() => undefined);
      if (file.mime.startsWith("video/"))
        await this.videoJobs.enqueue(file.id).catch(() => undefined);
      await job.updateProgress(100);
    } catch (error) {
      if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) {
        if (file.status !== FileStatus.Ready) file.status = FileStatus.Failed;
        session.status = UploadStatus.Failed;
        await this.files.save(file);
        await this.sessions.save(session);
      }
      throw error;
    }
  }

  private async ensureAlbumItem(session: UploadSession, file: FileEntity): Promise<AlbumItem | null> {
    if (!session.albumId || !/^(image|video)\//.test(file.mime)) return null;
    return this.db.transaction(async (manager) => {
      const album = await manager.getRepository(AlbumEntity).findOne({ where: { id: session.albumId! }, lock: { mode: "pessimistic_write" } });
      if (!album) return null;
      const repo = manager.getRepository(AlbumItem);
      const existing = await repo.findOneBy({ albumId: album.id, fileId: file.id });
      if (existing) return existing;
      const last = await repo.findOne({ where: { albumId: album.id }, order: { sortOrder: "DESC" } });
      const item = await repo.save(repo.create({ albumId: album.id, fileId: file.id, kind: file.mime.startsWith("image/") ? "image" : "video",
        sortOrder: (last?.sortOrder ?? -1) + 1, caption: { km: "", en: "" }, width: file.width, height: file.height,
        durationSec: file.durationSec, thumbnailFileId: file.thumbnailFileId, variant320FileId: null, variant720FileId: null,
        blurhash: file.metadata?.blurhash ?? null, telegramTopicId: session.topicId, telegramChatId: session.destinationChatId,
        telegramMessageId: file.telegramMessageId, telegramUniqueId: file.telegramUniqueId, contentRating: album.rating }));
      if (!album.coverFileId && file.mime.startsWith("image/")) await manager.getRepository(AlbumEntity).update(album.id, { coverFileId: file.id });
      return item;
    });
  }
}
