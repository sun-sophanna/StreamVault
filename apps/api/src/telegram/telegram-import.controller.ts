import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { CommitImportDto, ScanImportDto } from "./telegram-import.dto";
import { TelegramImportQueue } from "./telegram-import.queue";
import { TelegramImportService } from "./telegram-import.service";
import { TelegramRateLimiter } from "./telegram-rate-limiter.service";

@ApiTags("telegram imports")
@ApiBearerAuth()
@Controller("telegram/import")
@Roles(UserRole.Admin, UserRole.Editor)
@UseGuards(JwtAuthGuard, RolesGuard)
export class TelegramImportController {
  constructor(
    @Inject(TelegramImportService)
    private readonly imports: TelegramImportService,
    @Inject(TelegramImportQueue) private readonly queue: TelegramImportQueue,
    @Inject(TelegramRateLimiter) private readonly limiter: TelegramRateLimiter,
  ) {}

  @Post("scan")
  @HttpCode(200)
  async scan(@Body() dto: ScanImportDto, @Req() request: AuthenticatedRequest) {
    await this.limiter.check(`scan:${request.user.id}`, 10);
    return this.imports.scan(dto);
  }

  @Post("commit")
  @HttpCode(202)
  async commit(
    @Body() dto: CommitImportDto,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.limiter.check(`commit:${request.user.id}`, 3);
    return this.queue.enqueue(dto, request.user.id);
  }

  @Get("jobs/:id")
  status(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    return this.queue.status(id, request.user.id);
  }
}
