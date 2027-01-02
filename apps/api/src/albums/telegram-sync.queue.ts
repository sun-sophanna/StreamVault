import { createHash, randomUUID } from "node:crypto";
import { Inject, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Job, Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { DataSource } from "typeorm";
import { JobTrackerService, safeJobError } from "../jobs/job-tracker.service";
import { AlbumEntity, AlbumModel } from "./album.entities";
import { TelegramSyncService } from "./telegram-sync.service";

type SyncJob = { targetId: string; actorId: string | null; force?: boolean; itemIds?: string[] };
type SyncJobType = "sync-model" | "sync-album" | "pull-album" | "upload-items";

@Injectable()
export class TelegramSyncQueue implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramSyncQueue.name);
  private readonly queueName: string;
  private readonly redisUrl: string;
  private queue!: Queue<SyncJob>;
  private worker!: Worker<SyncJob>;
  private queueConnection!: IORedis;
  private workerConnection!: IORedis;

  constructor(
    @Inject(ConfigService) config: ConfigService,
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(TelegramSyncService) private readonly sync: TelegramSyncService,
    @Inject(JobTrackerService) private readonly tracker: JobTrackerService,
  ) {
    this.queueName = `album-telegram-sync-${createHash("sha256").update(config.getOrThrow<string>("DATABASE_URL")).digest("hex").slice(0, 16)}`;
    this.redisUrl = config.getOrThrow<string>("REDIS_URL");
  }

  async onModuleInit(): Promise<void> {
    this.queueConnection = new IORedis(this.redisUrl, { maxRetriesPerRequest: null });
    this.workerConnection = new IORedis(this.redisUrl, { maxRetriesPerRequest: null });
    this.queue = new Queue<SyncJob>(this.queueName, { connection: this.queueConnection });
    this.worker = new Worker<SyncJob>(this.queueName, (job) => this.process(job),
      { connection: this.workerConnection, concurrency: 1 });
    this.worker.on("error", () => this.logger.error("Album Telegram sync worker connection error"));
    this.worker.on("failed", (job, error) => {
      if (!job) return;
      void this.tracker.failed(this.queue, job, error, job.data.targetId).catch(() => this.logger.error("Could not track Telegram sync failure"));
      if (job.attemptsMade < (job.opts.attempts ?? 1)) return;
      const repo = job.name === "sync-model" ? this.db.getRepository(AlbumModel) : this.db.getRepository(AlbumEntity);
      void repo.update(job.data.targetId, { telegramSyncStatus: "failed", telegramSyncError: safeJobError(error) }).catch(() => this.logger.error("Could not save Telegram sync error"));
    });
    await this.queue.waitUntilReady();
    await this.tracker.register(this.queue);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
    if (this.workerConnection) await this.workerConnection.quit();
    if (this.queueConnection) await this.queueConnection.quit();
  }

  async enqueue(type: SyncJobType, targetId: string, actorId: string | null, force = false, itemIds?: string[]): Promise<{ jobId: string }> {
    const job = await this.queue.add(type, { targetId, actorId, force, itemIds }, {
      jobId: `${type}-${targetId}-${randomUUID()}`, attempts: 4, backoff: { type: "exponential", delay: 3000 },
      removeOnComplete: { age: 86400 }, removeOnFail: false,
    });
    await this.tracker.track(this.queue, job, targetId);
    return { jobId: job.id! };
  }

  async status(jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (!job) throw new NotFoundException("Telegram sync job not found");
    return { jobId, status: await job.getState(), progress: job.progress,
      result: job.returnvalue as unknown, error: job.failedReason ? safeJobError(job.failedReason) : null };
  }

  private async process(job: Job<SyncJob>): Promise<unknown> {
    await job.updateProgress(0);
    const { targetId, actorId, force } = job.data;
    if (job.name === "sync-model") await this.sync.syncModel(targetId, actorId, force);
    else if (job.name === "sync-album") await this.sync.syncAlbum(targetId, actorId, force);
    else if (job.name === "pull-album") {
      if (!actorId) throw new Error("A user is required to pull an album");
      const result = await this.sync.pull(targetId, actorId);
      await job.updateProgress(100);
      return result;
    } else if (job.name === "upload-items") {
      const result = await this.sync.uploadItemsToTopic(targetId, job.data.itemIds ?? [], actorId);
      await job.updateProgress(100);
      return result;
    }
    await job.updateProgress(100);
    return { synced: true };
  }
}
