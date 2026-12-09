import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { unlink } from "node:fs/promises";
import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ConflictException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { FileStatus } from "@streamvault/shared";
import { Job, Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { Repository } from "typeorm";
import { TelegramService } from "../telegram/telegram.service";
import { VideoJobsService } from "../jobs/video-jobs.service";
import { FileEntity } from "./file.entity";
import { UploadSession, UploadStatus } from "./upload-session.entity";
import { AuditService } from "../audit/audit.service";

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
    await this.queue.waitUntilReady();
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
    await this.queue.add(
      "transfer",
      { sessionId },
      {
        jobId: sessionId,
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );
  }

  async cancel(sessionId: string): Promise<void> {
    const job = await this.queue.getJob(sessionId);
    if (!job) return;
    if (await job.isActive()) throw new ConflictException("Transfer is active");
    await job.remove();
  }

  private async process(job: Job<TransferJob>): Promise<void> {
    const session = await this.sessions.findOneBy({ id: job.data.sessionId });
    if (!session?.fileId || session.status !== UploadStatus.Queued) return;
    const file = await this.files.findOneBy({ id: session.fileId });
    if (!file) return;
    if (file.status === FileStatus.Ready) {
      session.status = UploadStatus.Complete;
      await this.sessions.save(session);
      await unlink(session.tempPath).catch(() => undefined);
      return;
    }
    try {
      file.status = FileStatus.Processing;
      await this.files.save(file);
      const checksum = createHash("sha256");
      for await (const chunk of createReadStream(session.tempPath))
        checksum.update(chunk);
      const channel = await this.telegram.pickChannel(Number(session.size));
      const messageId = await this.telegram.uploadStream(
        channel.id,
        createReadStream(session.tempPath),
        session.name,
        Number(session.size),
        session.mime,
      );
      file.channelId = channel.id;
      file.telegramMessageId = messageId;
      file.checksum = checksum.digest("hex");
      file.status = FileStatus.Ready;
      await this.files.save(file);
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
    } catch (error) {
      if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) {
        file.status = FileStatus.Failed;
        session.status = UploadStatus.Failed;
        await this.files.save(file);
        await this.sessions.save(session);
      }
      throw error;
    }
  }
}
