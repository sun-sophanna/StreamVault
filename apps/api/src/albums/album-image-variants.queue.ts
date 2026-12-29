import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { FileStatus } from "@streamvault/shared";
import { Job, Queue, Worker } from "bullmq";
import { encode } from "blurhash";
import IORedis from "ioredis";
import sharp from "sharp";
import { DataSource } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { JobTrackerService } from "../jobs/job-tracker.service";
import { TelegramService } from "../telegram/telegram.service";
import { AlbumItem } from "./album.entities";

type VariantJob = { itemId: string };

@Injectable()
export class AlbumImageVariantsQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AlbumImageVariantsQueue.name);
  private readonly queueName: string;
  private queue!: Queue<VariantJob>;
  private worker!: Worker<VariantJob>;
  private queueConnection!: IORedis;
  private workerConnection!: IORedis;
  constructor(
    @Inject(ConfigService) config: ConfigService,
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(JobTrackerService) private readonly tracker: JobTrackerService,
  ) {
    this.queueName = `album-image-variants-${createHash("sha256").update(config.getOrThrow<string>("DATABASE_URL")).digest("hex").slice(0, 16)}`;
    this.redisUrl = config.getOrThrow<string>("REDIS_URL");
  }
  private readonly redisUrl: string;

  async onModuleInit(): Promise<void> {
    this.queueConnection = new IORedis(this.redisUrl, { maxRetriesPerRequest: null });
    this.workerConnection = new IORedis(this.redisUrl, { maxRetriesPerRequest: null });
    this.queue = new Queue<VariantJob>(this.queueName, { connection: this.queueConnection });
    this.worker = new Worker<VariantJob>(this.queueName, (job) => this.process(job), { connection: this.workerConnection, concurrency: 2 });
    this.worker.on("error", () => this.logger.error("Album variant worker connection error"));
    this.worker.on("failed", (job, error) => { if (job) void this.tracker.failed(this.queue, job, error, job.data.itemId).catch(() => this.logger.error("Album variant failure tracking error")); });
    await this.queue.waitUntilReady();
    await this.tracker.register(this.queue);
    void this.enqueueMissingLargeVariants().catch(() => this.logger.error("Album variant backfill enqueue failed"));
  }
  private async enqueueMissingLargeVariants(): Promise<void> {
    let cursor = "00000000-0000-0000-0000-000000000000";
    for (;;) {
      const rows = await this.db.query(`SELECT id FROM album_items WHERE id > $1::uuid AND kind='image'
        AND variant_1280_file_id IS NULL AND deleted_at IS NULL ORDER BY id LIMIT 100`, [cursor]) as Array<{ id: string }>;
      if (!rows.length) return;
      for (const row of rows) await this.enqueue(row.id);
      cursor = rows[rows.length - 1]!.id;
    }
  }
  async onModuleDestroy(): Promise<void> {
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
    if (this.workerConnection) await this.workerConnection.quit();
    if (this.queueConnection) await this.queueConnection.quit();
  }
  async enqueue(itemId: string): Promise<void> {
    const job = await this.queue.add("variants", { itemId }, { jobId: `${itemId}-v2`, attempts: 3, backoff: { type: "exponential", delay: 1000 }, removeOnComplete: { age: 86400 }, removeOnFail: false });
    await this.tracker.track(this.queue, job, itemId);
  }
  private async process(job: Job<VariantJob>): Promise<void> {
    await job.updateProgress(0);
    const items = this.db.getRepository(AlbumItem);
    const item = await items.findOneBy({ id: job.data.itemId });
    if (!item || item.kind !== "image" || (item.variant320FileId && item.variant720FileId && item.variant1280FileId)) return;
    const files = this.db.getRepository(FileEntity);
    const source = await files.findOneBy({ id: item.fileId });
    if (!source || source.status !== FileStatus.Ready || !source.channelId || source.telegramMessageId === null || !source.mime.startsWith("image/")) return;
    const size = Number(source.size);
    if (!Number.isSafeInteger(size) || size < 1 || size > 10 * 1024 * 1024) throw new Error("Album image size is invalid");
    const stream = await this.telegram.downloadRange(source.channelId, source.telegramMessageId, 0, size - 1, source.telegramFileId, size);
    const chunks: Buffer[] = [];
    let received = 0;
    for await (const chunk of stream) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      received += bytes.length;
      if (received > 10 * 1024 * 1024) throw new Error("Album image exceeds 10 MB");
      chunks.push(bytes);
    }
    const original = Buffer.concat(chunks);
    await job.updateProgress(25);
    const pixels = await sharp(original).rotate().resize(32, 32, { fit: "cover" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const blurhash = encode(new Uint8ClampedArray(pixels.data), pixels.info.width, pixels.info.height, 4, 3);
    for (const [index, width] of [320, 720, 1280].entries()) {
      const current = await items.findOneBy({ id: item.id });
      if (!current) return;
      if (width === 320 && current.variant320FileId || width === 720 && current.variant720FileId || width === 1280 && current.variant1280FileId) continue;
      const bytes = await sharp(original).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
      const channel = await this.telegram.pickChannel(bytes.length);
      const name = `${item.id}-${width}-${randomUUID()}.webp`;
      const messageId = await this.telegram.uploadStream(channel.id, Readable.from(bytes), name, bytes.length, "image/webp");
      const variant = await files.save(files.create({ name, size: String(bytes.length), mime: "image/webp", folderId: null,
        channelId: channel.id, telegramMessageId: messageId, status: FileStatus.Ready }));
      await items.update(item.id, width === 320 ? { variant320FileId: variant.id, blurhash } : width === 720 ? { variant720FileId: variant.id, blurhash } : { variant1280FileId: variant.id, blurhash });
      await job.updateProgress(index === 0 ? 50 : index === 1 ? 75 : 95);
    }
    await job.updateProgress(100);
  }
}
