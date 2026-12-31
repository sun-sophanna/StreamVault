import { createHash } from "node:crypto";
import {
  Inject,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { FileSource } from "@streamvault/shared";
import { Job, Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { Api } from "teleproto";
import { MediaIndexService } from "./media-index.service";
import { CommitImportDto, ImportMode } from "./telegram-import.dto";
import { TelegramImportService } from "./telegram-import.service";
import { mediaFromMessage } from "./telegram-media";
import { TelegramService } from "./telegram.service";
import { JobTrackerService } from "../jobs/job-tracker.service";

interface ImportJobData extends CommitImportDto {
  userId: string;
}
interface ImportProgress {
  processed: number;
  imported: number;
  skipped: number;
  total: number;
}

@Injectable()
export class TelegramImportQueue implements OnModuleInit, OnModuleDestroy {
  private queue!: Queue<ImportJobData>;
  private worker!: Worker<ImportJobData>;
  private queueConnection!: IORedis;
  private workerConnection!: IORedis;
  private readonly name: string;

  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(TelegramImportService)
    private readonly imports: TelegramImportService,
    @Inject(MediaIndexService) private readonly index: MediaIndexService,
    @Inject(JobTrackerService) private readonly tracker: JobTrackerService,
  ) {
    this.name = `telegram-imports-${createHash("sha256")
      .update(config.getOrThrow<string>("DATABASE_URL"))
      .digest("hex")
      .slice(0, 16)}`;
  }

  async onModuleInit(): Promise<void> {
    const url = this.config.getOrThrow<string>("REDIS_URL");
    this.queueConnection = new IORedis(url, { maxRetriesPerRequest: null });
    this.workerConnection = new IORedis(url, { maxRetriesPerRequest: null });
    this.queue = new Queue(this.name, { connection: this.queueConnection });
    this.worker = new Worker(this.name, (job) => this.process(job), {
      connection: this.workerConnection,
      concurrency: 1,
    });
    this.worker.on("error", () => undefined);
    this.worker.on("failed", (job, error) => {
      if (job) void this.tracker.failed(this.queue, job, error, null).catch(() => undefined);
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

  async enqueue(dto: CommitImportDto, userId: string): Promise<{ id: string }> {
    await this.imports.requireFolder(dto.folderId);
    await this.imports.resolveSource(dto.source);
    const job = await this.queue.add(
      "import",
      {
        source: dto.source,
        messageIds: dto.messageIds,
        folderId: dto.folderId ?? null,
        mode: dto.mode ?? ImportMode.Copy,
        userId,
      },
      {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: { age: 86400 },
        removeOnFail: { age: 86400 },
      },
    );
    if (!job.id) throw new Error("Import job has no ID");
    await this.tracker.track(this.queue, job, null);
    return { id: job.id };
  }

  async status(id: string, userId: string) {
    const job = await this.queue.getJob(id);
    if (!job || job.data.userId !== userId)
      throw new NotFoundException("Import job not found");
    return {
      id,
      status: await job.getState(),
      progress: job.progress,
      result: job.returnvalue ?? null,
    };
  }

  async process(job: Job<ImportJobData>): Promise<ImportProgress> {
    await job.updateProgress(0);
    const client = await this.telegram.getMtprotoClient();
    const source = await this.imports.resolveSource(job.data.source);
    const sourceRecord =
      job.data.mode === ImportMode.Reference
        ? await this.imports.ensureSource(source)
        : null;
    const progress: ImportProgress = {
      processed: 0,
      imported: 0,
      skipped: 0,
      total: job.data.messageIds.length,
    };
    for (const id of job.data.messageIds) {
      const messages = await this.telegram.retry(() =>
        client.getMessages(source, { ids: id }),
      );
      const message = messages[0];
      const media =
        message instanceof Api.Message ? mediaFromMessage(message) : null;
      if (!media || (await this.index.alreadyImported(media.uniqueId))) {
        progress.skipped++;
      } else if (job.data.mode === ImportMode.Reference && sourceRecord) {
        const saved = await this.index.saveMedia({
          channelId: sourceRecord.id,
          messageId: id,
          media,
          source: FileSource.Import,
          folderId: job.data.folderId,
          ownerId: job.data.userId,
          originalChatId: source.id.toString(),
          originalMessageId: id,
          isReference: true,
        });
        progress[saved.duplicate ? "skipped" : "imported"]++;
      } else {
        const storage = await this.telegram.pickChannel(media.size || 1);
        const destination = await this.telegram.resolveEntity(storage);
        const forwarded = await this.telegram.retry(() =>
          client.forwardMessages(destination, {
            messages: id,
            fromPeer: source,
          }),
        );
        const copied = forwarded[0];
        if (!(copied instanceof Api.Message))
          throw new Error("Telegram forward returned no message");
        this.telegram.markSystemMessage(storage.id, copied.id);
        const saved = await this.index.saveMedia({
          channelId: storage.id,
          messageId: copied.id,
          media,
          source: FileSource.Import,
          folderId: job.data.folderId,
          ownerId: job.data.userId,
          originalChatId: source.id.toString(),
          originalMessageId: id,
        });
        progress[saved.duplicate ? "skipped" : "imported"]++;
      }
      progress.processed++;
      await job.updateProgress(progress);
    }
    return progress;
  }
}
