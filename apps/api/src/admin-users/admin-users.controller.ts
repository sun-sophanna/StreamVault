import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Req,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { IsBoolean, IsEnum, IsOptional } from "class-validator";
import { DataSource, IsNull } from "typeorm";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { User } from "../users/user.entity";
import { AuditInterceptor } from "../audit/audit.interceptor";

class UpdateUserDto {
  @IsOptional() @IsEnum(UserRole) role?: UserRole;
  @IsOptional() @IsBoolean() disabled?: boolean;
}

@ApiTags("admin-users")
@ApiBearerAuth()
@Controller("admin/users")
@Roles(UserRole.Admin)
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class AdminUsersController {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}

  @Get()
  async list() {
    const users = await this.db
      .getRepository(User)
      .find({ order: { createdAt: "DESC" } });
    return users.map(
      ({ id, email, role, locale, disabledAt, createdAt, updatedAt }) => ({
        id,
        email,
        role,
        locale,
        disabledAt,
        createdAt,
        updatedAt,
      }),
    );
  }

  @Get(":id/activity")
  activity(@Param("id", ParseUUIDPipe) id: string) {
    return this.db.query(
      `SELECT id, action, target_type AS "entityType", target_id AS "entityId", created_at AS "createdAt" FROM admin_audit_logs WHERE actor_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [id],
    );
  }

  @Patch(":id")
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const repo = this.db.getRepository(User);
    const user = await repo.findOneBy({ id });
    if (!user) throw new NotFoundException("User not found");
    if (
      user.id === request.user.id &&
      (dto.disabled || (dto.role && dto.role !== UserRole.Admin))
    )
      throw new BadRequestException("Cannot remove your own admin access");
    if (
      user.role === UserRole.Admin &&
      (dto.disabled || (dto.role && dto.role !== UserRole.Admin))
    ) {
      const activeAdmins = await repo.countBy({
        role: UserRole.Admin,
        disabledAt: IsNull(),
      });
      if (activeAdmins <= 1)
        throw new BadRequestException("At least one active admin is required");
    }
    if (dto.role !== undefined) user.role = dto.role;
    if (dto.disabled !== undefined) {
      user.disabledAt = dto.disabled ? new Date() : null;
      if (dto.disabled) user.refreshTokenHash = null;
    }
    await repo.save(user);
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      locale: user.locale,
      disabledAt: user.disabledAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  @Delete(":id")
  async remove(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    if (id === request.user.id)
      throw new BadRequestException("Cannot delete your own account");
    const repo = this.db.getRepository(User);
    const user = await repo.findOneBy({ id });
    if (!user) throw new NotFoundException("User not found");
    if (
      user.role === UserRole.Admin &&
      (await repo.countBy({ role: UserRole.Admin, disabledAt: IsNull() })) <= 1
    )
      throw new BadRequestException("At least one active admin is required");
    user.refreshTokenHash = null;
    await repo.save(user);
    await repo.softDelete(id);
    return { deleted: true };
  }
}
