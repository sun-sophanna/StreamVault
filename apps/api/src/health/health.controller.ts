import { Controller, Get, Inject } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { HealthResponse, HealthStatus } from "@streamvault/shared";
import { HealthService } from "./health.service";

@Controller("health")
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  @Get("live")
  @SkipThrottle()
  live(): HealthResponse {
    return { status: HealthStatus.Healthy };
  }

  @Get()
  @SkipThrottle()
  getHealth() {
    return this.health.readiness();
  }
}
