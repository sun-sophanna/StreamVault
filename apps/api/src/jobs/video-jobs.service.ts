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
import { IsNull, Repository } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { TelegramService } from "../telegram/telegram.service";
import { HlsJobsService } from "./hls-jobs.service";

const run = promisify(execFile);
const ffprobe = createRequire(__filename)("ffprobe-static") as { path: string };
interface VideoJob {
  fileId: string;
}
interface ProbeResult {
  format?: { duration?: string };
  streams?: Array<{
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
  }>;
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
    this.worker.on("failed", (job) =>
      this.logger.warn(
        `Video metadata job failed for ${job?.data.fileId ?? "unknown file"}`,
      ),
    );
    await this.queue.waitUntilReady();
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
    await this.queue.add(
      "probe-and-thumbnail",
      { fileId },
      {
        jobId: fileId,
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );
  }

  private async scan(): Promise<void> {
    const files = await this.files.find({
      where: { status: FileStatus.Ready, thumbnailFileId: IsNull() },
      take: 100,
    });
    for (const file of files)
      if (file.mime.startsWith("video/")) await this.enqueue(file.id);
  }

  private async process(job: Job<VideoJob>): Promise<void> {
    const file = await this.files.findOneBy({ id: job.data.fileId });
    if (
      !file ||
      file.status !== FileStatus.Ready ||
      !file.mime.startsWith("video/") ||
      file.thumbnailFileId ||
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
      let metadata = await this.probe(videoPath).catch(() => null);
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
      metadata = metadata ?? (await this.probe(videoPath));
      const video = metadata.streams?.find(
        (stream) => stream.codec_type === "video",
      );
      if (!video) throw new Error("Video stream was not found");
      const duration = Number(metadata.format?.duration ?? 0);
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
      const thumb = await this.uploadImage(file, thumbPath, "thumbnail");
      file.posterFileId = poster.id;
      file.thumbnailFileId = thumb.id;
      file.durationSec =
        Number.isFinite(duration) && duration >= 0
          ? Math.round(duration)
          : null;
      file.width = video.width ?? null;
      file.height = video.height ?? null;
      file.videoCodec = video.codec_name ?? null;
      await this.files.save(file);
      await this.hlsJobs.enqueue(file.id).catch(() => undefined);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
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
