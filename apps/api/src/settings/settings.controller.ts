import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { UpdateSettingDto } from "./settings.dto";
import { SettingsService } from "./settings.service";

@ApiTags("site")
@Controller("site")
export class SiteConfigController {
  constructor(
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}
  @Get("config")
  @Header("Cache-Control", "public, max-age=60")
  config() {
    return this.settings.publicConfig();
  }
}

@ApiTags("admin settings")
@ApiBearerAuth()
@Controller("admin/settings")
@Roles(UserRole.Admin)
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminSettingsController {
  constructor(
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}
  @Get(":group") get(@Param("group") group: string) {
    return this.settings.getGroup(group);
  }
  @Put(":group") update(
    @Param("group") group: string,
    @Body() dto: UpdateSettingDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.settings.update(group, dto.version, dto.value, request.user.id);
  }
}
