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
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserLocale, UserRole, UserStatus } from "@streamvault/shared";
import { IsBoolean, IsEnum, IsOptional, IsString, IsUUID, Length } from "class-validator";
import { DataSource, IsNull } from "typeorm";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RequirePermissions } from "../auth/require-permissions.decorator";
import { PermissionsGuard } from "../auth/permissions.guard";
import { User } from "../users/user.entity";
import { AuditLog } from "../audit/audit-log.entity";
import { Role } from "../users/role.entity";
import { PermissionService } from "../auth/permission.service";
import { ForbiddenException } from "@nestjs/common";

class UpdateUserDto {
  @IsOptional() @IsEnum(UserRole) role?: UserRole;
  @IsOptional() @IsUUID() roleId?: string;
  @IsOptional() @IsString() @Length(1, 160) displayName?: string;
  @IsOptional() @IsString() @Length(1, 40) phone?: string;
  @IsOptional() @IsUUID() avatarFileId?: string;
  @IsOptional() @IsEnum(UserLocale) locale?: UserLocale;
  @IsOptional() @IsBoolean() disabled?: boolean;
}

class UpdateStatusDto {
  @IsEnum(UserStatus) status!: UserStatus;
  @IsOptional() @IsString() @Length(1, 500) reason?: string;
  @IsOptional() @IsString() until?: string;
}

function adminUser(user: User) {
  const { id, email, displayName, avatarFileId, phone, role, roleId, locale,
    status, statusReason, statusUntil, createdVia, telegramUserId,
    lastLoginAt, lastLoginIp, emailVerifiedAt, disabledAt, createdAt, updatedAt } = user;
  return { id, email, displayName, avatarFileId, phone, role, roleId, locale,
    status, statusReason, statusUntil, createdVia, telegramUserId,
    lastLoginAt, lastLoginIp, emailVerifiedAt, disabledAt, createdAt, updatedAt };
}

@ApiTags("admin-users")
@ApiBearerAuth()
@Controller("admin/users")
@RequirePermissions("users.manage")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminUsersController {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(PermissionService) private readonly permissions: PermissionService,
  ) {}

  @Get()
  async list() {
    const users = await this.db
      .getRepository(User)
      .find({ order: { createdAt: "DESC" } });
    return users.map(adminUser);
  }

  @Patch(":id/status")
  async updateStatus(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    if (id === request.user.id && dto.status !== UserStatus.Active)
      throw new BadRequestException("Cannot suspend or ban yourself");
    const until = dto.until ? new Date(dto.until) : null;
    if (dto.until && (Number.isNaN(until?.getTime()) || until! <= new Date()))
      throw new BadRequestException("End date must be in the future");
    return this.db.transaction(async (manager) => {
      await manager.query("SELECT pg_advisory_xact_lock($1)", [7253202]);
      const repo = manager.getRepository(User);
      const user = await repo.findOneBy({ id });
      if (!user) throw new NotFoundException("User not found");
      if (user.role === UserRole.Admin && user.status === UserStatus.Active && dto.status !== UserStatus.Active &&
        await repo.countBy({ role: UserRole.Admin, status: UserStatus.Active, deletedAt: IsNull() }) <= 1)
        throw new BadRequestException("At least one active admin is required");
      const before = adminUser(user);
      user.status = dto.status;
      user.statusReason = dto.status === UserStatus.Active ? null : dto.reason ?? null;
      user.statusUntil = dto.status === UserStatus.Suspended ? until : null;
      user.disabledAt = dto.status === UserStatus.Active ? null : new Date();
      if (dto.status !== UserStatus.Active) { user.refreshTokenHash = null; user.authTokenVersion += 1; }
      await repo.save(user);
      const after = adminUser(user);
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.status", targetType: "user", targetId: id, details: { before, after } });
      return after;
    });
  }

  @Post(":id/force-logout")
  async forceLogout(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(User);
      const user = await repo.findOneBy({ id });
      if (!user) throw new NotFoundException("User not found");
      user.authTokenVersion += 1;
      user.refreshTokenHash = null;
      await repo.save(user);
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.force_logout", targetType: "user", targetId: id, details: { before: { authTokenVersion: user.authTokenVersion - 1 }, after: { authTokenVersion: user.authTokenVersion } } });
      return { revoked: true };
    });
  }

  @Get(":id/activity")
  activity(@Param("id", ParseUUIDPipe) id: string) {
    return this.db.query(
      `SELECT id, action, target_type AS "entityType", target_id AS "entityId", created_at AS "createdAt" FROM admin_audit_logs WHERE actor_id = $1 OR target_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [id],
    );
  }

  @Patch(":id")
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.db.transaction(async (manager) => {
      await manager.query("SELECT pg_advisory_xact_lock($1)", [7253202]);
      const repo = manager.getRepository(User);
      const user = await repo.findOneBy({ id });
      if (!user) throw new NotFoundException("User not found");
      if (user.id === request.user.id && (dto.disabled || dto.role !== undefined || dto.roleId !== undefined))
        throw new BadRequestException("Cannot change your own admin access");
      const before = adminUser(user);
      let nextRole: Role | null = null;
      if (dto.roleId) {
        nextRole = await manager.getRepository(Role).findOneBy({ id: dto.roleId });
        if (!nextRole) throw new NotFoundException("Role not found");
      } else if (dto.role) {
        nextRole = await manager.getRepository(Role).findOneBy({ name: dto.role });
      }
      if (nextRole) {
        const owned = await this.permissions.forUser(request.user);
        if (!nextRole.permissions.every((permission) => owned.includes(permission)))
          throw new ForbiddenException("Cannot grant permissions you do not have");
        user.roleId = nextRole.id;
        user.role = nextRole.isSystem ? nextRole.name as UserRole : UserRole.Viewer;
      }
      if (dto.displayName !== undefined) user.displayName = dto.displayName;
      if (dto.phone !== undefined) user.phone = dto.phone;
      if (dto.avatarFileId !== undefined) user.avatarFileId = dto.avatarFileId;
      if (dto.locale !== undefined) user.locale = dto.locale;
      if (dto.disabled !== undefined) {
        user.disabledAt = dto.disabled ? new Date() : null;
        user.status = dto.disabled ? UserStatus.Suspended : UserStatus.Active;
        if (dto.disabled) { user.refreshTokenHash = null; user.authTokenVersion += 1; }
      }
      if (before.role === UserRole.Admin && before.status === UserStatus.Active &&
        (user.role !== UserRole.Admin || user.status !== UserStatus.Active)) {
        const activeAdmins = await repo.countBy({ role: UserRole.Admin, status: UserStatus.Active, deletedAt: IsNull() });
        if (activeAdmins <= 1) throw new BadRequestException("At least one active admin is required");
      }
      await repo.save(user);
      const after = adminUser(user);
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.update", targetType: "user", targetId: id, details: { before, after } });
      return after;
    });
  }

  @Delete(":id")
  async remove(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    if (id === request.user.id)
      throw new BadRequestException("Cannot delete your own account");
    return this.db.transaction(async (manager) => {
      await manager.query("SELECT pg_advisory_xact_lock($1)", [7253202]);
      const repo = manager.getRepository(User);
      const user = await repo.findOneBy({ id });
      if (!user) throw new NotFoundException("User not found");
      if (user.role === UserRole.Admin && user.status === UserStatus.Active &&
        await repo.countBy({ role: UserRole.Admin, status: UserStatus.Active, deletedAt: IsNull() }) <= 1)
        throw new BadRequestException("At least one active admin is required");
      const before = adminUser(user);
      user.authTokenVersion += 1;
      user.refreshTokenHash = null;
      await repo.save(user);
      await repo.softDelete(id);
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.delete", targetType: "user", targetId: id, details: { before, after: null } });
      return { deleted: true };
    });
  }
}
