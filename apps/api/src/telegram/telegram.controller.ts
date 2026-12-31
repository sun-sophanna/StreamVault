import { Body, Controller, Inject, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { RegisterChannelDto } from "./dto/register-channel.dto";
import { TelegramService } from "./telegram.service";

@ApiTags("telegram")
@ApiBearerAuth()
@Controller("telegram/channels")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.Admin)
export class TelegramController {
  constructor(
    @Inject(TelegramService) private readonly telegram: TelegramService,
  ) {}

  @Post()
  register(@Body() dto: RegisterChannelDto) {
    return this.telegram.registerChannel(dto);
  }
}
