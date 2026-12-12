import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserCreatedVia, UserLocale, UserRole, UserStatus } from "@streamvault/shared";
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min, MinLength } from "class-validator";
import { Type } from "class-transformer";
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
import { randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { Throttle } from "@nestjs/throttler";
import { ActionTokenService } from "../auth/action-token.service";
import { AuthSession } from "../users/auth-session.entity";
import { TelegramLink } from "../telegram/telegram-link.entity";

class UpdateUserDto {
  @IsOptional() @IsEnum(UserRole) role?: UserRole;
  @IsOptional() @IsUUID() roleId?: string;
  @IsOptional() @IsString() @Length(1, 160) displayName?: string;
  @IsOptional() @IsString() @Length(1, 40) phone?: string;
  @IsOptional() @IsUUID() avatarFileId?: string | null;
  @IsOptional() @IsEnum(UserLocale) locale?: UserLocale;
  @IsOptional() @IsBoolean() disabled?: boolean;
}

class UpdateStatusDto {
  @IsEnum(UserStatus) status!: UserStatus;
  @IsOptional() @IsString() @Length(1, 500) reason?: string;
  @IsOptional() @IsString() until?: string;
}

class ListUsersDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsEnum(UserStatus) status?: UserStatus;
  @IsOptional() @IsEnum(UserCreatedVia) createdVia?: UserCreatedVia;
  @IsOptional() @IsString() createdFrom?: string;
  @IsOptional() @IsString() createdTo?: string;
  @IsOptional() @IsString() lastLoginFrom?: string;
  @IsOptional() @IsString() lastLoginTo?: string;
  @IsOptional() @IsIn(["createdAt", "lastLoginAt", "email", "displayName"]) sort?: "createdAt" | "lastLoginAt" | "email" | "displayName";
  @IsOptional() @IsIn(["ASC", "DESC"]) order?: "ASC" | "DESC";
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

class CreateUserDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(8) password!: string;
  @IsOptional() @IsString() @Length(1, 160) displayName?: string;
  @IsOptional() @IsUUID() roleId?: string;
  @IsOptional() @IsEnum(UserLocale) locale?: UserLocale;
}

class InviteUserDto {
  @IsEmail() email!: string;
  @IsOptional() @IsString() @Length(1, 160) displayName?: string;
  @IsOptional() @IsUUID() roleId?: string;
  @IsOptional() @IsEnum(UserLocale) locale?: UserLocale;
}

class LinkTelegramDto {
  @IsString() telegramUserId!: string;
}

class BulkUsersDto {
  @IsArray() @ArrayMaxSize(100) @IsUUID("4", { each: true }) ids!: string[];
  @IsIn(["role", "suspend", "delete"]) action!: "role" | "suspend" | "delete";
  @IsOptional() @IsUUID() roleId?: string;
  @IsOptional() @IsString() reason?: string;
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
    @Inject(ActionTokenService) private readonly actionTokens: ActionTokenService,
  ) {}

  @Get()
  async list(@Query() query: ListUsersDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const builder = this.db.getRepository(User).createQueryBuilder("user").leftJoin(Role, "role", "role.id = user.roleId");
    if (query.search?.trim()) {
      builder.andWhere("(user.email ILIKE :search OR user.display_name ILIKE :search OR CAST(user.telegram_user_id AS text) ILIKE :search)", { search: `%${query.search.trim()}%` });
    }
    if (query.role) builder.andWhere("(role.name = :role OR CAST(role.id AS text) = :role)", { role: query.role });
    if (query.status) builder.andWhere("user.status = :status", { status: query.status });
    if (query.createdVia) builder.andWhere("user.created_via = :createdVia", { createdVia: query.createdVia });
    for (const [field, value, operator] of [
      ["created_at", query.createdFrom, ">="], ["created_at", query.createdTo, "<="],
      ["last_login_at", query.lastLoginFrom, ">="], ["last_login_at", query.lastLoginTo, "<="],
    ] as const) {
      if (!value) continue;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) throw new BadRequestException("Invalid date filter");
      builder.andWhere(`user.${field} ${operator} :${field}${operator === ">=" ? "From" : "To"}`, { [`${field}${operator === ">=" ? "From" : "To"}`]: date });
    }
    const sort = query.sort ?? "createdAt";
    builder.orderBy(`user.${sort}`, query.order ?? "DESC", "NULLS LAST").addOrderBy("user.id", "ASC");
    const [items, total] = await builder.skip((page - 1) * pageSize).take(pageSize).getManyAndCount();
    return { items: items.map(adminUser), total, page, pageSize };
  }

  private async assignableRole(actor: User, roleId: string | undefined): Promise<Role> {
    const role = roleId
      ? await this.db.getRepository(Role).findOneBy({ id: roleId })
      : await this.db.getRepository(Role).findOneBy({ name: UserRole.Viewer });
    if (!role) throw new NotFoundException("Role not found");
    const owned = await this.permissions.forUser(actor);
    if (!role.permissions.every((permission) => owned.includes(permission)))
      throw new ForbiddenException("Cannot grant permissions you do not have");
    return role;
  }

  @Post()
  async create(@Body() dto: CreateUserDto, @Req() request: AuthenticatedRequest) {
    const email = dto.email.trim().toLowerCase();
    if (await this.db.getRepository(User).existsBy({ email })) throw new ConflictException("Email already registered");
    const role = await this.assignableRole(request.user, dto.roleId);
    const user = this.db.getRepository(User).create({ email, displayName: dto.displayName ?? null,
      passwordHash: await argon2.hash(dto.password), roleId: role.id,
      role: role.isSystem ? role.name as UserRole : UserRole.Viewer,
      locale: dto.locale ?? UserLocale.Khmer, createdVia: UserCreatedVia.Admin,
      mustChangePassword: true, refreshTokenHash: null });
    await this.db.getRepository(User).save(user);
    await this.db.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.create", targetType: "user", targetId: user.id, details: { before: null, after: adminUser(user) } });
    return adminUser(user);
  }

  @Post("invite")
  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  async invite(@Body() dto: InviteUserDto, @Req() request: AuthenticatedRequest) {
    const email = dto.email.trim().toLowerCase();
    if (await this.db.getRepository(User).existsBy({ email })) throw new ConflictException("Email already registered");
    const role = await this.assignableRole(request.user, dto.roleId);
    const user = this.db.getRepository(User).create({ email, displayName: dto.displayName ?? null,
      passwordHash: await argon2.hash(randomBytes(32).toString("base64url")), roleId: role.id,
      role: role.isSystem ? role.name as UserRole : UserRole.Viewer,
      locale: dto.locale ?? UserLocale.Khmer, createdVia: UserCreatedVia.Invite,
      mustChangePassword: true, refreshTokenHash: null });
    await this.db.getRepository(User).save(user);
    try { await this.actionTokens.send(user, "invite"); }
    catch (error) { await this.db.getRepository(User).delete(user.id); throw error; }
    await this.db.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.invite", targetType: "user", targetId: user.id, details: { before: null, after: adminUser(user) } });
    return adminUser(user);
  }

  @Get("export")
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header("Content-Disposition", "attachment; filename=users.csv")
  async exportCsv(@Query() query: ListUsersDto): Promise<string> {
    const rows = ["email,displayName,role,status,createdVia,lastLoginAt,createdAt"];
    let page = 1;
    let total = 0;
    do {
      const result = await this.list({ ...query, page, pageSize: 100 });
      total = result.total;
      for (const user of result.items) {
        const values = [user.email, user.displayName, user.role, user.status, user.createdVia, user.lastLoginAt, user.createdAt];
        rows.push(values.map((value) => {
          const text = value instanceof Date ? value.toISOString() : String(value ?? "");
          const safe = /^[=+@-]/.test(text) ? `'${text}` : text;
          return `"${safe.replaceAll('"', '""')}"`;
        }).join(","));
      }
      page += 1;
    } while ((page - 1) * 100 < total);
    return `\uFEFF${rows.join("\r\n")}\r\n`;
  }

  @Post("bulk")
  async bulk(@Body() dto: BulkUsersDto, @Req() request: AuthenticatedRequest) {
    if (!dto.ids.length) throw new BadRequestException("Select at least one user");
    if (dto.ids.includes(request.user.id)) throw new BadRequestException("Cannot change yourself in bulk");
    if (dto.action === "role" && !dto.roleId) throw new BadRequestException("Role is required");
    const results = [];
    for (const id of [...new Set(dto.ids)]) {
      if (dto.action === "role") results.push(await this.update(id, { roleId: dto.roleId }, request));
      else if (dto.action === "suspend") results.push(await this.updateStatus(id, { status: UserStatus.Suspended, reason: dto.reason }, request));
      else results.push(await this.remove(id, request));
    }
    return { count: results.length };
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
      await manager.getRepository(AuthSession).update({ userId: id }, { revokedAt: new Date(), refreshTokenHash: null });
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.force_logout", targetType: "user", targetId: id, details: { before: { authTokenVersion: user.authTokenVersion - 1 }, after: { authTokenVersion: user.authTokenVersion } } });
      return { revoked: true };
    });
  }

  @Post(":id/reset-password")
  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  async resetPassword(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    const user = await this.db.getRepository(User).findOneBy({ id });
    if (!user) throw new NotFoundException("User not found");
    await this.actionTokens.send(user, "reset");
    await this.db.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.send_reset", targetType: "user", targetId: id, details: { before: null, after: { sent: true } } });
    return { sent: true };
  }

  @Get(":id/sessions")
  async sessions(@Param("id", ParseUUIDPipe) id: string) {
    const sessions = await this.db.getRepository(AuthSession).find({ where: { userId: id }, order: { createdAt: "DESC" }, take: 100 });
    return sessions.map(({ id: sessionId, ip, userAgent, lastUsedAt, revokedAt, createdAt }) => ({ id: sessionId, ip, userAgent, lastUsedAt, revokedAt, createdAt }));
  }

  @Delete(":id/sessions/:sessionId")
  async deleteSession(@Param("id", ParseUUIDPipe) id: string, @Param("sessionId", ParseUUIDPipe) sessionId: string, @Req() request: AuthenticatedRequest) {
    const repo = this.db.getRepository(AuthSession);
    const session = await repo.findOneBy({ id: sessionId, userId: id });
    if (!session) throw new NotFoundException("Session not found");
    await repo.update({ id: sessionId }, { revokedAt: new Date(), refreshTokenHash: null });
    await this.db.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.revoke_session", targetType: "user", targetId: id, details: { before: { sessionId, revokedAt: session.revokedAt }, after: { sessionId, revokedAt: new Date() } } });
    return { revoked: true };
  }

  @Post(":id/telegram-link")
  async linkTelegram(@Param("id", ParseUUIDPipe) id: string, @Body() dto: LinkTelegramDto, @Req() request: AuthenticatedRequest) {
    if (!/^\d{1,20}$/.test(dto.telegramUserId)) throw new BadRequestException("Invalid Telegram user ID");
    const user = await this.db.getRepository(User).findOneBy({ id });
    if (!user) throw new NotFoundException("User not found");
    if (await this.db.getRepository(TelegramLink).existsBy({ telegramUserId: dto.telegramUserId }))
      throw new ConflictException("Telegram account already linked");
    await this.db.transaction(async (manager) => {
      await manager.getRepository(TelegramLink).delete({ userId: id });
      await manager.getRepository(TelegramLink).save({ userId: id, telegramUserId: dto.telegramUserId });
      await manager.getRepository(User).update({ id }, { telegramUserId: dto.telegramUserId });
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.telegram_link", targetType: "user", targetId: id, details: { before: { telegramUserId: user.telegramUserId }, after: { telegramUserId: dto.telegramUserId } } });
    });
    return { telegramUserId: dto.telegramUserId };
  }

  @Delete(":id/telegram-link")
  async unlinkTelegram(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    const user = await this.db.getRepository(User).findOneBy({ id });
    if (!user) throw new NotFoundException("User not found");
    await this.db.transaction(async (manager) => {
      await manager.getRepository(TelegramLink).delete({ userId: id });
      await manager.getRepository(User).update({ id }, { telegramUserId: null });
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.telegram_unlink", targetType: "user", targetId: id, details: { before: { telegramUserId: user.telegramUserId }, after: { telegramUserId: null } } });
    });
    return { telegramUserId: null };
  }

  @Get(":id/watch-history")
  watchHistory(@Param("id", ParseUUIDPipe) id: string) {
    return this.db.query(`SELECT p.id, p.media_id AS "mediaId", m.slug, m.original_title AS "title", p.episode_id AS "episodeId", p.position_sec AS "positionSec", p.updated_at AS "updatedAt" FROM watch_progress p JOIN media m ON m.id = p.media_id WHERE p.user_id = $1 ORDER BY p.updated_at DESC LIMIT 100`, [id]);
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
    @Query("anonymize") anonymize?: string,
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
      if (anonymize === "true") {
        user.email = `deleted-${user.id}@invalid.local`;
        user.displayName = null;
        user.phone = null;
        user.avatarFileId = null;
        user.telegramUserId = null;
        user.lastLoginIp = null;
      }
      await repo.save(user);
      await manager.getRepository(AuthSession).update({ userId: id }, { revokedAt: new Date(), refreshTokenHash: null });
      if (anonymize === "true") await manager.getRepository(TelegramLink).delete({ userId: id });
      await repo.softDelete(id);
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.delete", targetType: "user", targetId: id, details: { before, after: { deleted: true, anonymized: anonymize === "true" } } });
      return { deleted: true };
    });
  }
}
