import { Controller, Get, Inject, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { DataSource } from "typeorm";
import { ConfigService } from "@nestjs/config";
import { createHash } from "node:crypto";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";

@ApiTags("admin-dashboard")
@ApiBearerAuth()
@Controller("admin/dashboard")
@Roles(UserRole.Admin, UserRole.Editor)
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminDashboardController {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}

  @Get()
  async overview() {
    const [totals, channels, plays, topTitles, recentUploads, failedJobs] =
      await Promise.all([
        this.db.query(
          `SELECT (SELECT count(*)::int FROM media WHERE deleted_at IS NULL) AS titles, (SELECT count(*)::int FROM files WHERE deleted_at IS NULL) AS files, (SELECT count(*)::int FROM files WHERE deleted_at IS NULL AND created_at >= now() - interval '30 days') AS uploads, (SELECT count(*)::int FROM play_events WHERE started_at >= now() - interval '30 days') AS plays`,
        ),
        this.db.query(
          `SELECT id, title, used_bytes AS "usedBytes", is_active AS "isActive" FROM telegram_channels WHERE kind = 'storage' ORDER BY title`,
        ),
        this.db.query(
          `SELECT to_char(days.day::date, 'YYYY-MM-DD') AS day, count(p.id)::int AS count FROM generate_series(current_date - interval '29 days', current_date, interval '1 day') AS days(day) LEFT JOIN play_events p ON p.started_at >= days.day AND p.started_at < days.day + interval '1 day' GROUP BY days.day ORDER BY days.day`,
        ),
        this.db.query(
          `SELECT m.id, m.slug, coalesce(km.title, en.title, m.slug) AS title, count(p.id)::int AS plays FROM play_events p JOIN media m ON m.id = p.media_id LEFT JOIN media_translations km ON km.media_id = m.id AND km.locale = 'km' LEFT JOIN media_translations en ON en.media_id = m.id AND en.locale = 'en' WHERE p.started_at >= now() - interval '30 days' AND m.deleted_at IS NULL GROUP BY m.id, km.title, en.title ORDER BY plays DESC, title LIMIT 10`,
        ),
        this.db.query(
          `SELECT id, name, mime, size, status, created_at AS "createdAt" FROM files WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 10`,
        ),
        this.db.query(
          `SELECT id, name, status, hls_status AS "hlsStatus", created_at AS "createdAt" FROM files WHERE deleted_at IS NULL AND (status = 'failed' OR hls_status = 'failed') ORDER BY created_at DESC LIMIT 10`,
        ),
      ]);
    const queueFailures = await this.failedQueueJobs();
    return {
      totals: totals[0],
      channels,
      plays,
      topTitles,
      recentUploads,
      failedJobs: [...queueFailures, ...failedJobs].slice(0, 10),
    };
  }

  private async failedQueueJobs() {
    const digest = createHash("sha256")
      .update(this.config.getOrThrow<string>("DATABASE_URL"))
      .digest("hex")
      .slice(0, 16);
    const connection = new IORedis(
      this.config.getOrThrow<string>("REDIS_URL"),
      {
        lazyConnect: true,
        connectTimeout: 1000,
        maxRetriesPerRequest: null,
        retryStrategy: () => null,
      },
    );
    connection.on("error", () => undefined);
    const queues = [
      "telegram-file-transfers",
      "video-metadata",
      "telegram-imports",
    ].map((name) => new Queue(`${name}-${digest}`, { connection }));
    try {
      const jobs = await Promise.all(
        queues.map((queue) => queue.getFailed(0, 9)),
      );
      return jobs
        .flat()
        .slice(0, 10)
        .map((job) => ({
          id: job.id ?? job.name,
          name: job.name,
          status: "failed",
          hlsStatus: "none",
          createdAt: new Date(job.timestamp).toISOString(),
        }));
    } catch {
      return [];
    } finally {
      await Promise.all(queues.map((queue) => queue.close()));
      connection.disconnect();
    }
  }
}
