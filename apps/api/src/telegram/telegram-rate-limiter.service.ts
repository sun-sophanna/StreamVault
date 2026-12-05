import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  OnModuleDestroy,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import IORedis from "ioredis";

@Injectable()
export class TelegramRateLimiter implements OnModuleDestroy {
  private readonly redis: IORedis;

  constructor(@Inject(ConfigService) config: ConfigService) {
    this.redis = new IORedis(config.getOrThrow<string>("REDIS_URL"), {
      maxRetriesPerRequest: 2,
    });
  }

  async check(key: string, limit: number): Promise<void> {
    const redisKey = `streamvault:import-rate:${key}`;
    const count = await this.redis.incr(redisKey);
    if (count === 1) await this.redis.expire(redisKey, 60);
    if (count > limit)
      throw new HttpException(
        "Too many import requests",
        HttpStatus.TOO_MANY_REQUESTS,
      );
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
