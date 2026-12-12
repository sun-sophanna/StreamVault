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
import { AuthenticatedRequest } from "./auth.types";
import { LoginDto } from "./dto/login.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { RegisterDto } from "./dto/register.dto";
import { PlayerPreferencesDto } from "./dto/player-preferences.dto";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { Roles } from "./roles.decorator";
import { RolesGuard } from "./roles.guard";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post("register")
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post("login")
  @Throttle({ default: { limit: 10, ttl: 5 * 60_000 } })
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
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
    await this.auth.logout(request.user.id);
    return { success: true };
  }

  @Get("me")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return {
      id: request.user.id,
      email: request.user.email,
      role: request.user.role,
      locale: request.user.locale,
      createdAt: request.user.createdAt,
      updatedAt: request.user.updatedAt,
      playerPreferences: request.user.playerPreferences,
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
