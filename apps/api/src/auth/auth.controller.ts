import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Patch,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { AuthenticatedRequest, toPublicUser } from "./auth.types";
import { LoginDto } from "./dto/login.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { RegisterDto } from "./dto/register.dto";
import { PlayerPreferencesDto } from "./dto/player-preferences.dto";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { Roles } from "./roles.decorator";
import { RolesGuard } from "./roles.guard";
import { PermissionService } from "./permission.service";
import { ActionTokenService } from "./action-token.service";
import { AccountLinkDto, ResetRequestDto } from "./dto/account-link.dto";
import { TelegramAuthDto, TelegramBrowserAuthDto } from "./dto/telegram-auth.dto";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PermissionService) private readonly permissions: PermissionService,
    @Inject(ActionTokenService) private readonly actionTokens: ActionTokenService,
  ) {}

  @Post("register")
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  register(@Body() dto: RegisterDto, @Req() request: { ip?: string; headers: { "user-agent"?: string } }) {
    return this.auth.register(dto, request.ip, request.headers["user-agent"]);
  }

  @Post("login")
  @Throttle({ default: { limit: 10, ttl: 5 * 60_000 } })
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Req() request: { ip?: string; headers: { "user-agent"?: string } }) {
    return this.auth.login(dto, request.ip, request.headers["user-agent"]);
  }

  @Post("telegram")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  telegram(@Body() dto: TelegramAuthDto, @Req() request: { ip?: string; headers: { "user-agent"?: string } }) {
    return this.auth.loginTelegram(dto.initData, "mini", request.ip, request.headers["user-agent"]);
  }

  @Post("telegram/browser")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  telegramBrowser(@Body() dto: TelegramBrowserAuthDto, @Req() request: { ip?: string; headers: { "user-agent"?: string } }) {
    return this.auth.loginTelegram(dto.data, "widget", request.ip, request.headers["user-agent"]);
  }

  @Post("telegram/link")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  linkTelegram(@Body() dto: TelegramAuthDto, @Req() request: AuthenticatedRequest) {
    return this.auth.linkTelegram(request.user.id, dto.initData, "mini");
  }

  @Post("telegram/browser/link")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  linkTelegramBrowser(@Body() dto: TelegramBrowserAuthDto, @Req() request: AuthenticatedRequest) {
    return this.auth.linkTelegram(request.user.id, dto.data, "widget");
  }

  @Post("accept-invite")
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  async acceptInvite(@Body() dto: AccountLinkDto) {
    await this.actionTokens.consume(dto.token, "invite", dto.password);
    return { success: true };
  }

  @Post("reset-password/request")
  @Throttle({ default: { limit: 5, ttl: 60 * 60_000 } })
  async requestReset(@Body() dto: ResetRequestDto) {
    await this.actionTokens.requestReset(dto.email);
    return { success: true };
  }

  @Post("reset-password/confirm")
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  async confirmReset(@Body() dto: AccountLinkDto) {
    await this.actionTokens.consume(dto.token, "reset", dto.password);
    return { success: true };
  }

  @Post("refresh")
  @Throttle({ default: { limit: 20, ttl: 5 * 60_000 } })
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post("logout")
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async logout(
    @Req() request: AuthenticatedRequest,
  ): Promise<{ success: true }> {
    await this.auth.logout(request.user.id, request.sessionId);
    return { success: true };
  }

  @Get("me")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async me(@Req() request: AuthenticatedRequest) {
    return {
      ...toPublicUser(request.user),
      permissions: await this.permissions.forUser(request.user),
    };
  }

  @Patch("player-preferences")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  playerPreferences(
    @Req() request: AuthenticatedRequest,
    @Body() dto: PlayerPreferencesDto,
  ) {
    return this.auth.savePlayerPreferences(request.user.id, dto);
  }

  @Get("users")
  @ApiBearerAuth()
  @Roles(UserRole.Admin)
  @UseGuards(JwtAuthGuard, RolesGuard)
  users() {
    return this.auth.listUsers();
  }
}
