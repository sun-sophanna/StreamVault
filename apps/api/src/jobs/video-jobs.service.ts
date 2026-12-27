import { createHash, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { FileSource, FileStatus } from "@streamvault/shared";
import { Job, Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { Repository } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { TelegramService } from "../telegram/telegram.service";
import { HlsJobsService } from "./hls-jobs.service";
import { JobTrackerService } from "./job-tracker.service";
import { mapProbeMetadata, needsVideoProbe, type ProbeResult } from "./probe-metadata";

const run = promisify(execFile);
const ffprobe = createRequire(__filename)("ffprobe-static") as { path: string };
interface VideoJob {
  fileId: string;
  count?: number;
}
@Injectable()
export class VideoJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VideoJobsService.name);
  private queue!: Queue<VideoJob>;
  private worker!: Worker<VideoJob>;
  private queueConnection!: IORedis;
  private workerConnection!: IORedis;
  private timer?: NodeJS.Timeout;
  private readonly queueName: string;

  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(HlsJobsService) private readonly hlsJobs: HlsJobsService,
    @Inject(JobTrackerService) private readonly tracker: JobTrackerService,
  ) {
    this.queueName = `video-metadata-${createHash("sha256").update(config.getOrThrow<string>("DATABASE_URL")).digest("hex").slice(0, 16)}`;
  }

  async onModuleInit(): Promise<void> {
    const url = this.config.getOrThrow<string>("REDIS_URL");
    this.queueConnection = new IORedis(url, { maxRetriesPerRequest: null });
    this.workerConnection = new IORedis(url, { maxRetriesPerRequest: null });
    this.queue = new Queue<VideoJob>(this.queueName, {
      connection: this.queueConnection,
    });
    this.worker = new Worker<VideoJob>(
      this.queueName,
      (job) => this.process(job),
      { connection: this.workerConnection, concurrency: 1 },
    );
    this.worker.on("error", () =>
      this.logger.error("Video job worker connection error"),
    );
    this.worker.on("failed", (job, error) => {
      this.logger.warn(`Video metadata job failed for ${job?.data.fileId ?? "unknown file"}`);
      if (job) void this.tracker.failed(this.queue, job, error, job.data.fileId).catch(() => this.logger.error("Could not record video job failure"));
    });
    await this.queue.waitUntilReady();
    await this.tracker.register(this.queue);
    await this.scan();
    this.timer = setInterval(() => {
      void this.scan().catch(() => this.logger.error("Video job scan failed"));
    }, 30_000);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
    if (this.workerConnection) await this.workerConnection.quit();
    if (this.queueConnection) await this.queueConnection.quit();
  }

  async enqueue(fileId: string): Promise<void> {
    if (!this.queue) return;
    const existing = await this.queue.getJob(fileId);
    if (existing) {
      const state = await existing.getState();
      if (["waiting", "active", "delayed", "failed"].includes(state)) return;
      await existing.remove();
    }
    const job = await this.queue.add(
      "probe-and-thumbnail",
      { fileId },
      {
        jobId: fileId,
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: { age: 86400 },
        removeOnFail: false,
      },
    );
    await this.tracker.track(this.queue, job, fileId);
  }

  async enqueueFrames(fileId: string, count: number): Promise<{ jobId: string }> {
    const file = await this.files.findOneBy({ id: fileId });
    if (!file || file.status !== FileStatus.Ready || !file.mime.startsWith("video/"))
      throw new BadRequestException("Video is not ready");
    const jobId = randomUUID();
    const job = await this.queue.add("extract-frames", { fileId, count }, { jobId, attempts: 2, backoff: { type: "exponential", delay: 3000 }, removeOnComplete: { age: 86400 }, removeOnFail: false });
    await this.tracker.track(this.queue, job, fileId);
    return { jobId };
  }

  async frames(fileId: string, jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (!job || job.name !== "extract-frames" || job.data.fileId !== fileId) return null;
    const files = await this.files.createQueryBuilder("file")
      .where("file.metadata->>'generatedFrameJobId' = :jobId", { jobId })
      .orderBy("file.createdAt", "ASC").getMany();
    const status = await job.getState();
    return { jobId, status, progress: job.progress, error: status === "failed" ? "Frame generation failed" : null, files: files.map((file) => ({ id: file.id, thumbnailUrl: `/files/${file.id}/image` })) };
  }

  private async scan(): Promise<void> {
    const files = await this.files.createQueryBuilder("file")
      .where("file.status = :status", { status: FileStatus.Ready })
      .andWhere("file.mime LIKE :mime", { mime: "video/%" })
      .andWhere("(file.thumbnail_file_id IS NULL OR (file.metadata->>'probedAt' IS NULL AND (file.metadata->>'durationSec' IS NULL OR file.metadata->>'width' IS NULL OR file.metadata->>'height' IS NULL OR file.metadata->>'videoCodec' IS NULL OR file.metadata->>'bitrate' IS NULL)))")
      .orderBy("file.createdAt", "DESC").take(100).getMany();
    for (const file of files) await this.enqueue(file.id);
  }

  private async process(job: Job<VideoJob>): Promise<void> {
    if (job.name === "extract-frames") return this.processFrames(job);
    await job.updateProgress(0);
    const file = await this.files.findOneBy({ id: job.data.fileId });
    if (
      !file ||
      file.status !== FileStatus.Ready ||
      !file.mime.startsWith("video/") ||
      !file.channelId ||
      file.telegramMessageId === null
    )
      return;
    const size = Number(file.size);
    if (!Number.isSafeInteger(size) || size <= 0) return;
    const directory = await mkdtemp(join(tmpdir(), "streamvault-video-"));
    const videoPath = join(directory, "source-video");
    const posterPath = join(directory, "poster.jpg");
    const thumbPath = join(directory, "thumbnail.jpg");
    try {
      const firstEnd = Math.min(size, 32 * 1024 * 1024) - 1;
      await pipeline(
        await this.telegram.downloadRange(
          file.channelId,
          file.telegramMessageId,
          0,
          firstEnd,
          file.telegramFileId,
          size,
        ),
        createWriteStream(videoPath),
      );
      if (firstEnd + 1 < size) {
        await pipeline(
          await this.telegram.downloadRange(
            file.channelId,
            file.telegramMessageId,
            firstEnd + 1,
            size - 1,
            file.telegramFileId,
            size,
          ),
          createWriteStream(videoPath, { flags: "a" }),
        );
      }
      const probe = needsVideoProbe(file.metadata ?? {}) ? await this.probe(videoPath) : null;
      const metadata = probe ? mapProbeMetadata(probe, file.metadata ?? {}) : file.metadata ?? {};
      file.metadata = { ...metadata, fileName: file.name, size, caption: file.caption ?? undefined };
      file.durationSec = metadata.durationSec ?? file.durationSec;
      file.width = metadata.width ?? file.width;
      file.height = metadata.height ?? file.height;
      file.videoCodec = metadata.videoCodec ?? file.videoCodec;
      await this.files.save(file);
      await job.updateProgress(50);
      if (file.thumbnailFileId) {
        await job.updateProgress(100);
        return;
      }
      if (!metadata.width || !metadata.height) throw new Error("Video dimensions are unavailable");
      const duration = metadata.durationSec ?? 0;
      const at = Number.isFinite(duration) && duration > 0 ? duration * 0.1 : 0;
      await run(
        ffmpeg.path,
        [
          "-nostdin",
          "-loglevel",
          "error",
          "-ss",
          String(at),
          "-i",
          videoPath,
          "-frames:v",
          "1",
          "-q:v",
          "3",
          "-y",
          posterPath,
        ],
        { timeout: 120_000 },
      );
      await run(
        ffmpeg.path,
        [
          "-nostdin",
          "-loglevel",
          "error",
          "-i",
          posterPath,
          "-vf",
          "scale=320:-1",
          "-frames:v",
          "1",
          "-y",
          thumbPath,
        ],
        { timeout: 60_000 },
      );
      const poster = await this.uploadImage(file, posterPath, "poster");
      await job.updateProgress(75);
      const thumb = await this.uploadImage(file, thumbPath, "thumbnail");
      file.posterFileId = poster.id;
      file.thumbnailFileId = thumb.id;
      await this.files.save(file);
      await this.hlsJobs.enqueue(file.id).catch(() => undefined);
      await job.updateProgress(100);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  private async processFrames(job: Job<VideoJob>): Promise<void> {
    await job.updateProgress(0);
    const file = await this.files.findOneBy({ id: job.data.fileId });
    if (!file || file.status !== FileStatus.Ready || !file.channelId || file.telegramMessageId === null) throw new Error("Video is not ready");
    const size = Number(file.size);
    const directory = await mkdtemp(join(tmpdir(), "streamvault-frames-"));
    const sourcePath = join(directory, "video");
    try {
      await pipeline(await this.telegram.downloadRange(file.channelId, file.telegramMessageId, 0, size - 1, file.telegramFileId, size), createWriteStream(sourcePath));
      await job.updateProgress(20);
      const duration = file.durationSec || Number((await this.probe(sourcePath)).format?.duration ?? 0);
      if (!duration) throw new Error("Video duration unavailable");
      const count = Math.max(1, Math.min(12, job.data.count ?? 6));
      for (let index = 0; index < count; index++) {
        const imagePath = join(directory, `frame-${index}.webp`);
        await run(ffmpeg.path, ["-nostdin", "-loglevel", "error", "-ss", String(duration * (index + 1) / (count + 1)), "-i", sourcePath, "-frames:v", "1", "-vf", "scale=640:-2", "-y", imagePath], { timeout: 120_000 });
        const imageSize = (await stat(imagePath)).size;
        const channel = await this.telegram.pickChannel(imageSize);
        const name = `${file.id}-frame-${index}.webp`;
        const messageId = await this.telegram.uploadStream(channel.id, createReadStream(imagePath), name, imageSize, "image/webp");
        await this.files.save(this.files.create({ name, size: String(imageSize), mime: "image/webp", folderId: null, channelId: channel.id, telegramMessageId: messageId, status: FileStatus.Ready, metadata: { generatedFrameJobId: job.id } }));
        await job.updateProgress(20 + Math.round((index + 1) / count * 80));
      }
    } finally { await rm(directory, { recursive: true, force: true }); }
  }

  private async probe(path: string): Promise<ProbeResult> {
    const { stdout } = await run(
      ffprobe.path,
      ["-v", "error", "-show_format", "-show_streams", "-of", "json", path],
      { timeout: 60_000, maxBuffer: 2 * 1024 * 1024 },
    );
    return JSON.parse(stdout) as ProbeResult;
  }

  private async uploadImage(
    source: FileEntity,
    path: string,
    kind: string,
  ): Promise<FileEntity> {
    const size = (await stat(path)).size;
    const channel = await this.telegram.pickChannel(size);
    const name = `${source.id}-${kind}-${randomUUID()}.jpg`;
    const messageId = await this.telegram.uploadStream(
      channel.id,
      createReadStream(path),
      name,
      size,
      "image/jpeg",
    );
    return this.files.save(
      this.files.create({
        name,
        size: String(size),
        mime: "image/jpeg",
        folderId: null,
        channelId: channel.id,
        telegramMessageId: messageId,
        status: FileStatus.Ready,
        checksum: null,
        durationSec: null,
        thumbnailFileId: null,
        posterFileId: null,
        videoCodec: null,
        source: FileSource.Upload,
        originalChatId: null,
        originalMessageId: null,
        telegramUniqueId: null,
        telegramFileId: null,
        isReference: false,
        caption: null,
        width: null,
        height: null,
      }),
    );
  }
}
