import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import IORedis from "ioredis";
import { DataSource } from "typeorm";
import { TelegramService } from "../telegram/telegram.service";

type CheckStatus = "up" | "down" | "unconfigured";
type Readiness = { status: "healthy"; checks: Record<string, CheckStatus> };

@Injectable()
export class HealthService {
  private cached?: { expiresAt: number; result: Promise<Readiness> };
  constructor(
    @Inject(DataSource) private readonly database: DataSource,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(TelegramService) private readonly telegram: TelegramService,
  ) {}

  readiness(): Promise<Readiness> {
    if (this.cached && this.cached.expiresAt > Date.now())
      return this.cached.result;
    const result = this.runChecks();
    this.cached = { expiresAt: Date.now() + 5000, result };
    return result;
  }

  private async runChecks(): Promise<Readiness> {
    const [database, redis, telegram] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
      this.checkTelegram(),
    ]);
    const checks = { database, redis, telegram };
    if (Object.values(checks).some((status) => status !== "up")) {
      throw new ServiceUnavailableException({
        message: "Dependency check failed",
        checks,
      });
    }
    return { status: "healthy", checks };
  }

  private async checkDatabase(): Promise<CheckStatus> {
    try {
      await this.database.query("SELECT 1");
      return "up";
    } catch {
      return "down";
    }
  }

  private async checkRedis(): Promise<CheckStatus> {
    const client = new IORedis(this.config.getOrThrow<string>("REDIS_URL"), {
      lazyConnect: true,
      connectTimeout: 2000,
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
    });
    client.on("error", () => undefined);
    try {
      await client.connect();
      await client.ping();
      return "up";
    } catch {
      return "down";
    } finally {
      client.disconnect();
    }
  }

  private async checkTelegram(): Promise<CheckStatus> {
    const token = this.config.get<string>("TELEGRAM_BOT_TOKEN");
    if (token) {
      try {
        const response = await fetch(
          `https://api.telegram.org/bot${token}/getMe`,
          { signal: AbortSignal.timeout(3000) },
        );
        const result: unknown = await response.json();
        return response.ok &&
          typeof result === "object" &&
          result !== null &&
          "ok" in result &&
          result.ok === true
          ? "up"
          : "down";
      } catch {
        return "down";
      }
    }
    if (!this.telegram.hasMtprotoCredentials()) return "unconfigured";
    try {
      await (await this.telegram.getMtprotoClient()).getMe();
      return "up";
    } catch {
      return "down";
    }
  }
}
