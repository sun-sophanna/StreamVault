import { Inject, Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { FileStatus, HlsStatus } from "@streamvault/shared";
import { Job, Queue, QueueEvents } from "bullmq";
import IORedis from "ioredis";
import { DataSource } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { UploadSession, UploadStatus } from "../files/upload-session.entity";
import { JobRecord } from "./job-record.entity";

export function safeJobError(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /^[\p{L}][\p{L}\p{N} ,.;:()_-]{1,150}$/u.test(message) ? message : "Job failed during processing";
}

function percent(progress: Job["progress"]): number {
  if (typeof progress === "number") return Math.max(0, Math.min(100, Math.round(progress)));
  if (progress && typeof progress === "object" && "total" in progress && "processed" in progress) {
    const total = Number(progress.total);
    return total > 0 ? Math.max(0, Math.min(100, Math.round(Number(progress.processed) / total * 100))) : 0;
  }
  return 0;
}

@Injectable()
export class JobTrackerService implements OnModuleDestroy {
  private readonly logger = new Logger(JobTrackerService.name);
  private readonly queues = new Map<string, Queue>();
  private readonly events: QueueEvents[] = [];
  private readonly connections: IORedis[] = [];

  constructor(@Inject(DataSource) private readonly db: DataSource, @Inject(ConfigService) private readonly config: ConfigService) {}

  async register(queue: Queue): Promise<void> {
    if (this.queues.has(queue.name)) return;
    this.queues.set(queue.name, queue);
    const connection = new IORedis(this.config.getOrThrow<string>("REDIS_URL"), { maxRetriesPerRequest: null });
    const events = new QueueEvents(queue.name, { connection });
    this.connections.push(connection);
    this.events.push(events);
    const update = (jobId: string, state: "active" | "completed" | "failed" | "progress") => {
      void this.fromEvent(queue, jobId, state).catch(() => this.logger.error(`Could not sync ${queue.name} job event`));
    };
    events.on("active", ({ jobId }) => update(jobId, "active"));
    events.on("completed", ({ jobId }) => update(jobId, "completed"));
    events.on("failed", ({ jobId }) => update(jobId, "failed"));
    events.on("progress", ({ jobId }) => update(jobId, "progress"));
    events.on("error", () => this.logger.error(`Queue event connection error for ${queue.name}`));
    await events.waitUntilReady();
  }

  queue(name: string): Queue | undefined { return this.queues.get(name); }
  allQueues(): Queue[] { return [...this.queues.values()]; }

  async track(queue: Queue, job: Job, targetId: string | null): Promise<void> {
    if (!job.id) return;
    await this.db.getRepository(JobRecord).createQueryBuilder().insert().values({
      queue: queue.name, bullJobId: job.id, type: job.name, targetId, status: "waiting", progress: 0,
      error: null, attempts: 0, startedAt: null, finishedAt: null,
    }).orIgnore().execute();
  }

  async failed(queue: Queue, job: Job, error: unknown, targetId: string | null): Promise<void> {
    if (!job.id) return;
    await this.track(queue, job, targetId);
    const final = job.attemptsMade >= (job.opts.attempts ?? 1);
    await this.transition(queue.name, job.id, final ? "failed" : "delayed", percent(job.progress), job.attemptsMade,
      final ? safeJobError(error) : null);
  }

  private async fromEvent(queue: Queue, jobId: string, event: "active" | "completed" | "failed" | "progress"): Promise<void> {
    const job = await queue.getJob(jobId);
    if (!job) {
      if (event === "completed") await this.transition(queue.name, jobId, "completed", 100, 0);
      return;
    }
    const targetId = typeof job.data?.fileId === "string" ? job.data.fileId : typeof job.data?.sessionId === "string" ? job.data.sessionId : null;
    await this.track(queue, job, targetId);
    const state = event === "failed" ? await job.getState() : event === "progress" ? await job.getState() : event;
    await this.transition(queue.name, jobId, state, event === "completed" ? 100 : percent(job.progress), job.attemptsMade,
      state === "failed" ? safeJobError(job.failedReason) : null);
  }

  async transition(queue: string, bullJobId: string, status: string, progress: number, attempts: number, error: string | null = null): Promise<void> {
    const repo = this.db.getRepository(JobRecord);
    const record = await repo.findOneBy({ queue, bullJobId });
    if (!record || (record.status === "canceled" && status !== "waiting")) return;
    record.status = status;
    record.progress = progress;
    record.attempts = attempts;
    record.error = error;
    if (status === "active") record.startedAt ??= new Date();
    if (status === "completed" || status === "failed" || status === "canceled") record.finishedAt = new Date();
    await repo.save(record);
    if (status === "failed") await this.markTargetFailed(record);
  }

  private async markTargetFailed(record: JobRecord): Promise<void> {
    if (!record.targetId) return;
    if (record.type === "transcode-hls") {
      await this.db.getRepository(FileEntity).update(record.targetId, { hlsStatus: HlsStatus.Failed });
    } else if (record.type === "transfer") {
      const sessions = this.db.getRepository(UploadSession);
      const session = await sessions.findOneBy({ id: record.targetId });
      if (session) {
        await sessions.update(session.id, { status: UploadStatus.Failed });
        if (session.fileId) await this.db.getRepository(FileEntity).update(session.fileId, { status: FileStatus.Failed });
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    for (const event of this.events) await event.close();
    for (const connection of this.connections) await connection.quit();
  }
}
