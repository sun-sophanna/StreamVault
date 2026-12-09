import { Controller, Get, Inject, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { IsInt, IsOptional, Max, Min } from "class-validator";
import { Type } from "class-transformer";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AuditService } from "./audit.service";

class AuditQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) limit?: number;
}

@ApiTags("admin audit")
@ApiBearerAuth()
@Controller("admin/audit")
@Roles(UserRole.Admin)
@UseGuards(JwtAuthGuard, RolesGuard)
export class AuditController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}
  @Get() list(@Query() query: AuditQueryDto) {
    return this.audit.list(query.limit);
  }
}
