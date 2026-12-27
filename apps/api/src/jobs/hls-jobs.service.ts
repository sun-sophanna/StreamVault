import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { FileStatus, HlsStatus } from "@streamvault/shared";
import { Job, Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { Repository } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { TelegramService } from "../telegram/telegram.service";
import {
  hlsMasterPlaylist,
  planHlsRenditions,
  type HlsRendition,
} from "./hls-plan";
import { HlsStorageService } from "./hls-storage.service";
import { JobTrackerService } from "./job-tracker.service";

const run = promisify(execFile);
const ffprobe = createRequire(__filename)("ffprobe-static") as { path: string };
interface HlsJob {
  fileId: string;
}
interface ProbeResult {
  streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
}

@Injectable()
export class HlsJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HlsJobsService.name);
  private queue!: Queue<HlsJob>;
  private worker!: Worker<HlsJob>;
  private queueConnection!: IORedis;
  private workerConnection!: IORedis;
  private timer?: NodeJS.Timeout;
  private readonly queueName: string;

  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(HlsStorageService) private readonly storage: HlsStorageService,
    @Inject(JobTrackerService) private readonly tracker: JobTrackerService,
  ) {
    this.queueName = `transcode-hls-${createHash("sha256").update(config.getOrThrow<string>("DATABASE_URL")).digest("hex").slice(0, 16)}`;
  }

  async onModuleInit(): Promise<void> {
    const url = this.config.getOrThrow<string>("REDIS_URL");
    this.queueConnection = new IORedis(url, { maxRetriesPerRequest: null });
    this.workerConnection = new IORedis(url, { maxRetriesPerRequest: null });
    this.queue = new Queue<HlsJob>(this.queueName, {
      connection: this.queueConnection,
    });
    this.worker = new Worker<HlsJob>(
      this.queueName,
      (job) => this.process(job),
      {
        connection: this.workerConnection,
        concurrency: this.config.getOrThrow<number>("TRANSCODE_CONCURRENCY"),
      },
    );
    this.worker.on("error", () =>
      this.logger.error("HLS worker connection error"),
    );
    this.worker.on("failed", (job, error) => {
      this.logger.warn(`HLS job failed for ${job?.data.fileId ?? "unknown file"}`);
      if (job) void this.tracker.failed(this.queue, job, error, job.data.fileId).catch(() => this.logger.error("Could not record HLS job failure"));
    });
    await this.queue.waitUntilReady();
    await this.tracker.register(this.queue);
    await this.scan();
    this.timer = setInterval(() => {
      void this.scan().catch(() => this.logger.error("HLS job scan failed"));
    }, 30_000);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
    if (this.workerConnection) await this.workerConnection.quit();
    if (this.queueConnection) await this.queueConnection.quit();
  }

  async enqueue(fileId: string, force = false): Promise<void> {
    const file = await this.files.findOneBy({ id: fileId });
    if (
      !file ||
      file.status !== FileStatus.Ready ||
      !file.mime.startsWith("video/") ||
      !file.channelId ||
      file.telegramMessageId === null
    )
      throw new NotFoundException("Ready video not found");
    if (!this.queue) return;
    if (
      !force &&
      (file.hlsStatus === HlsStatus.Queued ||
        file.hlsStatus === HlsStatus.Processing ||
        file.hlsStatus === HlsStatus.Ready)
    )
      return;
    const existing = await this.queue.getJob(fileId);
    if (existing) {
      if (await existing.isActive())
        throw new ConflictException("HLS job is active");
      await existing.remove();
    }
    await this.files.update(fileId, { hlsStatus: HlsStatus.Queued });
    try {
      const job = await this.queue.add(
        "transcode-hls",
        { fileId },
        {
          jobId: fileId,
          attempts: 3,
          backoff: { type: "exponential", delay: 10_000 },
          removeOnComplete: { age: 86400 },
          removeOnFail: false,
        },
      );
      await this.tracker.track(this.queue, job, fileId);
    } catch (error) {
      await this.files.update(fileId, { hlsStatus: file.hlsStatus });
      throw error;
    }
  }

  async retry(
    fileId: string,
  ): Promise<{ fileId: string; hlsStatus: HlsStatus }> {
    await this.enqueue(fileId, true);
    return { fileId, hlsStatus: HlsStatus.Queued };
  }

  private async scan(): Promise<void> {
    const files = await this.files
      .createQueryBuilder("file")
      .where("file.status = :status", { status: FileStatus.Ready })
      .andWhere("file.hls_status = :hlsStatus", { hlsStatus: HlsStatus.None })
      .andWhere("file.mime LIKE 'video/%'")
      .andWhere("file.channel_id IS NOT NULL")
      .andWhere("file.telegram_message_id IS NOT NULL")
      .andWhere("(file.height IS NULL OR file.height >= 480)")
      .orderBy("file.createdAt", "ASC")
      .take(100)
      .getMany();
    for (const file of files) await this.enqueue(file.id);
  }

  private async process(job: Job<HlsJob>): Promise<void> {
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
    if (!Number.isSafeInteger(size) || size <= 0)
      throw new Error("Invalid source size");
    await this.files.update(file.id, { hlsStatus: HlsStatus.Processing });
    const temporary = await mkdtemp(join(tmpdir(), "streamvault-hls-"));
    const source = join(temporary, "source-video");
    const output = join(temporary, "output");
    try {
      await mkdir(output);
      await pipeline(
        await this.telegram.downloadRange(
          file.channelId,
          file.telegramMessageId,
          0,
          size - 1,
          file.telegramFileId,
          size,
        ),
        createWriteStream(source),
      );
      await job.updateProgress(15);
      const { stdout } = await run(
        ffprobe.path,
        ["-v", "error", "-show_streams", "-of", "json", source],
        { timeout: 120_000, maxBuffer: 2 * 1024 * 1024 },
      );
      const probe = JSON.parse(stdout) as ProbeResult;
      const video = probe.streams?.find(
        (stream) => stream.codec_type === "video",
      );
      if (!video?.width || !video.height)
        throw new Error("Video dimensions are unavailable");
      const renditions = planHlsRenditions(video.width, video.height);
      if (!renditions.length) {
        await this.files.update(file.id, {
          width: video.width,
          height: video.height,
          hlsStatus: HlsStatus.None,
        });
        return;
      }
      for (const [index, rendition] of renditions.entries()) {
        await this.transcode(source, output, rendition);
        await job.updateProgress(20 + Math.round((index + 1) / renditions.length * 65));
      }
      await writeFile(
        join(output, "master.m3u8"),
        hlsMasterPlaylist(renditions),
      );
      await this.storage.publish(file.id, output);
      await job.updateProgress(95);
      await this.files.update(file.id, {
        width: video.width,
        height: video.height,
        hlsStatus: HlsStatus.Ready,
      });
      await job.updateProgress(100);
    } catch (error) {
      await this.files.update(file.id, {
        hlsStatus:
          job.attemptsMade + 1 >= (job.opts.attempts ?? 1)
            ? HlsStatus.Failed
            : HlsStatus.Queued,
      });
      throw error;
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  }

  private async transcode(
    source: string,
    output: string,
    rendition: HlsRendition,
  ): Promise<void> {
    const directory = join(output, rendition.directory);
    await mkdir(directory, { recursive: true });
    await run(
      ffmpeg.path,
      [
        "-nostdin",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        source,
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-vf",
        `scale=${rendition.width}:${rendition.height}`,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-pix_fmt",
        "yuv420p",
        "-b:v",
        `${rendition.videoKbps}k`,
        "-maxrate",
        `${Math.round(rendition.videoKbps * 1.07)}k`,
        "-bufsize",
        `${rendition.videoKbps * 2}k`,
        "-sc_threshold",
        "0",
        "-force_key_frames",
        "expr:gte(t,n_forced*6)",
        "-c:a",
        "aac",
        "-b:a",
        `${rendition.audioKbps}k`,
        "-ac",
        "2",
        "-f",
        "hls",
        "-hls_time",
        "6",
        "-hls_playlist_type",
        "vod",
        "-hls_flags",
        "independent_segments",
        "-hls_segment_type",
        "mpegts",
        "-hls_segment_filename",
        join(directory, "segment_%05d.ts"),
        join(directory, "index.m3u8"),
      ],
      { timeout: 2 * 60 * 60 * 1000, maxBuffer: 2 * 1024 * 1024 },
    );
  }
}
