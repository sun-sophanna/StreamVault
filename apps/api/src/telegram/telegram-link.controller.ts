import { Controller, Get, Inject, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { TelegramLinkService } from "./telegram-link.service";

@ApiTags("telegram")
@ApiBearerAuth()
@Controller("telegram")
@UseGuards(JwtAuthGuard)
export class TelegramLinkController {
  constructor(
    @Inject(TelegramLinkService) private readonly links: TelegramLinkService,
  ) {}

  @Post("link-code")
  createCode(@Req() request: AuthenticatedRequest) {
    return this.links.createCode(request.user.id);
  }

  @Get("link-status")
  status(@Req() request: AuthenticatedRequest) {
    return this.links.status(request.user.id);
  }
}
