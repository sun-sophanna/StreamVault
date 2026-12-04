import { Controller, Get } from "@nestjs/common";
import { HealthResponse, HealthStatus } from "@streamvault/shared";

@Controller("health")
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return { status: HealthStatus.Healthy };
  }
}
