import { createHash } from "node:crypto";
import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { MediaService } from "./media.service";

interface PublishJob {
  scan: true;
}

@Injectable()
export class MediaPublishingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaPublishingService.name);
  private readonly name: string;
  private queue?: Queue<PublishJob>;
  private worker?: Worker<PublishJob>;
  private queueConnection?: IORedis;
  private workerConnection?: IORedis;

  constructor(
    @Inject(ConfigService) config: ConfigService,
    @Inject(MediaService) private readonly media: MediaService,
  ) {
    this.name = `publish-media-${createHash("sha256").update(config.getOrThrow<string>("DATABASE_URL")).digest("hex").slice(0, 16)}`;
    this.redisUrl = config.getOrThrow<string>("REDIS_URL");
  }
  private readonly redisUrl: string;

  async onModuleInit(): Promise<void> {
    this.queueConnection = new IORedis(this.redisUrl, {
      maxRetriesPerRequest: null,
    });
    this.workerConnection = new IORedis(this.redisUrl, {
      maxRetriesPerRequest: null,
    });
    this.queue = new Queue<PublishJob>(this.name, {
      connection: this.queueConnection,
    });
    this.worker = new Worker<PublishJob>(
      this.name,
      async () => this.media.publishDue(),
      { connection: this.workerConnection, concurrency: 1 },
    );
    this.worker.on("error", () =>
      this.logger.error("Media publishing worker connection error"),
    );
    this.worker.on("failed", () =>
      this.logger.error("Scheduled media publishing failed"),
    );
    await this.queue.upsertJobScheduler(
      "publish-due",
      { every: 60_000 },
      {
        name: "publish-due",
        data: { scan: true },
        opts: { removeOnComplete: 100, removeOnFail: 100 },
      },
    );
    await this.media.publishDue();
  }
  async onModuleDestroy(): Promise<void> {
    if (this.worker) await this.worker.close();
    if (this.queue) await this.queue.close();
    if (this.workerConnection) await this.workerConnection.quit();
    if (this.queueConnection) await this.queueConnection.quit();
  }
}
