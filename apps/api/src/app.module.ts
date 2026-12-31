import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import Joi from "joi";
import { AuthModule } from "./auth/auth.module";
import { databaseOptions } from "./database/database-options";
import { HealthModule } from "./health/health.module";
import { FilesModule } from "./files/files.module";
import { TelegramModule } from "./telegram/telegram.module";
import { StreamingModule } from "./streaming/streaming.module";
import { JobsModule } from "./jobs/jobs.module";
import { JobTrackingModule } from "./jobs/job-tracking.module";
import { MediaModule } from "./media/media.module";
import { AuditModule } from "./audit/audit.module";
import { SettingsModule } from "./settings/settings.module";
import { SearchModule } from "./search/search.module";
import { AdminDashboardModule } from "./admin-dashboard/admin-dashboard.module";
import { AdminUsersModule } from "./admin-users/admin-users.module";
import { TrashModule } from "./trash/trash.module";
import { MeModule } from "./users/me.module";
import { TelegramBrowserModule } from "./telegram-browser/telegram-browser.module";
import { AlbumsModule } from "./albums/albums.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env", "apps/api/.env"],
      validationSchema: Joi.object({
        PORT: Joi.number().port().default(3000),
        TRUST_PROXY: Joi.boolean().default(false),
        CORS_ORIGIN: Joi.string().uri().default("http://localhost:5173"),
        WEB_PUBLIC_URL: Joi.string().uri().optional(),
        TELEGRAM_MINI_APP_URL: Joi.string().uri({ scheme: "https" }).optional(),
        TELEGRAM_MINI_APP_SHORT_NAME: Joi.string().optional(),
        API_PUBLIC_URL: Joi.string().uri().optional(),
        SMTP_HOST: Joi.string().optional(),
        SMTP_PORT: Joi.number().port().default(587),
        SMTP_SECURE: Joi.boolean().default(false),
        SMTP_USER: Joi.string().optional(),
        SMTP_PASSWORD: Joi.string().optional(),
        SMTP_FROM: Joi.string().optional(),
        TMDB_API_KEY: Joi.string().allow("").optional(),
        DATABASE_URL: Joi.string()
          .uri({ scheme: ["postgres", "postgresql"] })
          .required(),
        DATABASE_MIGRATION_URL: Joi.string()
          .uri({ scheme: ["postgres", "postgresql"] })
          .optional(),
        REDIS_URL: Joi.string()
          .uri({ scheme: ["redis", "rediss"] })
          .required(),
        UPLOAD_TMP_DIR: Joi.string().optional(),
        STREAM_CACHE_GB: Joi.number().min(0).max(100).default(1),
        STREAM_CACHE_DIR: Joi.string().optional(),
        HLS_STORAGE_PATH: Joi.string().default("./.data/hls"),
        HLS_STORAGE_DRIVER: Joi.string().valid("local", "s3").default("local"),
        HLS_S3_ENDPOINT: Joi.when("HLS_STORAGE_DRIVER", {
          is: "s3",
          then: Joi.string().uri().required(),
          otherwise: Joi.string().uri().optional(),
        }),
        HLS_S3_REGION: Joi.when("HLS_STORAGE_DRIVER", {
          is: "s3",
          then: Joi.string().required(),
          otherwise: Joi.string().optional(),
        }),
        HLS_S3_BUCKET: Joi.when("HLS_STORAGE_DRIVER", {
          is: "s3",
          then: Joi.string().required(),
          otherwise: Joi.string().optional(),
        }),
        HLS_S3_ACCESS_KEY_ID: Joi.when("HLS_STORAGE_DRIVER", {
          is: "s3",
          then: Joi.string().required(),
          otherwise: Joi.string().optional(),
        }),
        HLS_S3_SECRET_ACCESS_KEY: Joi.when("HLS_STORAGE_DRIVER", {
          is: "s3",
          then: Joi.string().required(),
          otherwise: Joi.string().optional(),
        }),
        HLS_S3_PREFIX: Joi.string().optional(),
        HLS_USE_X_ACCEL: Joi.boolean().default(false),
        TRANSCODE_CONCURRENCY: Joi.number().integer().min(1).max(8).default(1),
        JWT_ACCESS_SECRET: Joi.string().min(32).required(),
        JWT_REFRESH_SECRET: Joi.string().min(32).required(),
        JWT_ACCESS_TTL: Joi.number().integer().positive().required(),
        JWT_REFRESH_TTL: Joi.number().integer().positive().required(),
        TELEGRAM_API_ID: Joi.number().integer().positive().optional(),
        TELEGRAM_API_HASH: Joi.string()
          .pattern(/^[a-fA-F0-9]{32}$/)
          .optional(),
        TELEGRAM_SESSION: Joi.string().optional(),
        TELEGRAM_STORAGE_CHAT_ID: Joi.string()
          .pattern(/^-?\d+$/)
          .optional(),
        TELEGRAM_ALLOWED_CHAT_IDS: Joi.string().optional(),
        TELEGRAM_BOT_USERNAME: Joi.string().optional(),
        TELEGRAM_BOT_TOKEN: Joi.string().optional(),
        TELEGRAM_WEBHOOK_URL: Joi.string()
          .uri({ scheme: ["https"] })
          .optional(),
        TELEGRAM_WEBHOOK_SECRET: Joi.string().min(16).optional(),
      }),
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.NODE_ENV === "test" ? "silent" : "info",
        redact: [
          "req.headers.authorization",
          "req.headers.cookie",
          "res.headers.set-cookie",
        ],
        serializers: {
          req: (request) => ({
            method: request.method,
            path: request.url?.split("?")[0],
            id: request.id,
          }),
        },
        autoLogging: {
          ignore: (request) => request.url?.startsWith("/health") ?? false,
        },
      },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        databaseOptions(config.getOrThrow<string>("DATABASE_URL")),
    }),
    HealthModule,
    AuditModule,
    SettingsModule,
    AuthModule,
    MeModule,
    TelegramModule,
    JobTrackingModule,
    TelegramBrowserModule,
    FilesModule,
    StreamingModule,
    JobsModule,
    MediaModule,
    AlbumsModule,
    SearchModule,
    AdminDashboardModule,
    AdminUsersModule,
    TrashModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
