import { Controller, Get, Inject, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { TelegramLinkService } from "./telegram-link.service";

@ApiTags("telegram")
@ApiBearerAuth()
@Controller("telegram")
@Roles(UserRole.Admin, UserRole.Editor)
@UseGuards(JwtAuthGuard, RolesGuard)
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
