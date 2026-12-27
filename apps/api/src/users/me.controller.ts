import { BadRequestException, Body, Controller, Delete, Get, Inject, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserLocale, UserRole, UserStatus } from "@streamvault/shared";
import * as argon2 from "argon2";
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, IsUUID, MinLength } from "class-validator";
import { DataSource, IsNull } from "typeorm";
import { AuditLog } from "../audit/audit-log.entity";
import { AuthenticatedRequest, toPublicUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionService } from "../auth/permission.service";
import { TelegramLink } from "../telegram/telegram-link.entity";
import { AuthSession } from "./auth-session.entity";
import { User } from "./user.entity";
import { UserAvatar } from "./user-avatar.entity";

class UpdateMeDto {
  @IsOptional() @IsString() displayName?: string;
  @IsOptional() @IsUUID() avatarFileId?: string | null;
  @IsOptional() @IsEnum(UserLocale) locale?: UserLocale;
  @IsOptional() @IsIn(["system", "light", "dark"]) theme?: "system" | "light" | "dark";
  @IsOptional() @IsBoolean() notifyNewEpisodes?: boolean;
}
class ChangePasswordDto {
  @IsString() currentPassword!: string;
  @IsString() @MinLength(8) newPassword!: string;
}
class DeleteMeDto { @IsString() password!: string; }

@ApiTags("me")
@ApiBearerAuth()
@Controller("me")
@UseGuards(JwtAuthGuard)
export class MeController {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(PermissionService) private readonly permissions: PermissionService,
  ) {}

  @Get()
  async get(@Req() request: AuthenticatedRequest) {
    return { ...toPublicUser(request.user), permissions: await this.permissions.forUser(request.user) };
  }

  @Patch()
  async update(@Body() dto: UpdateMeDto, @Req() request: AuthenticatedRequest) {
    const repo = this.db.getRepository(User);
    const user = request.user;
    const before = { displayName: user.displayName, avatarFileId: user.avatarFileId, locale: user.locale, theme: user.theme };
    if (dto.displayName !== undefined) user.displayName = dto.displayName.trim() || null;
    if (dto.avatarFileId !== undefined) user.avatarFileId = dto.avatarFileId;
    if (dto.locale !== undefined) user.locale = dto.locale;
    if (dto.theme !== undefined) user.theme = dto.theme;
    if (dto.notifyNewEpisodes !== undefined) user.telegramEpisodeAlertsAt = dto.notifyNewEpisodes ? user.telegramEpisodeAlertsAt ?? new Date() : null;
    await repo.save(user);
    await this.db.getRepository(AuditLog).save({ actorId: user.id, action: "user.self_update", targetType: "user", targetId: user.id, details: { before, after: { displayName: user.displayName, avatarFileId: user.avatarFileId, locale: user.locale, theme: user.theme } } });
    return { ...toPublicUser(user), permissions: await this.permissions.forUser(user) };
  }

  @Post("avatar")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 2 * 1024 * 1024 } }))
  async uploadAvatar(@UploadedFile() file: { buffer: Buffer; mimetype: string; size: number } | undefined, @Req() request: AuthenticatedRequest) {
    if (!file?.buffer || file.size < 1) throw new BadRequestException("Choose an image");
    const bytes = file.buffer;
    const valid = file.mimetype === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
      file.mimetype === "image/jpeg" && bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
      file.mimetype === "image/webp" && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
    if (!valid) throw new BadRequestException("Use a PNG, JPEG, or WebP image");
    return this.db.transaction(async (manager) => {
      const before = request.user.avatarFileId;
      const avatar = await manager.getRepository(UserAvatar).save({ userId: request.user.id, mime: file.mimetype, data: bytes });
      await manager.getRepository(User).update({ id: request.user.id }, { avatarFileId: avatar.id });
      if (before) await manager.getRepository(UserAvatar).delete({ id: before, userId: request.user.id });
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.avatar", targetType: "user", targetId: request.user.id, details: { before: { avatarFileId: before }, after: { avatarFileId: avatar.id } } });
      return { avatarFileId: avatar.id };
    });
  }

  @Delete("avatar")
  async deleteAvatar(@Req() request: AuthenticatedRequest) {
    const before = request.user.avatarFileId;
    await this.db.transaction(async (manager) => {
      await manager.getRepository(User).update({ id: request.user.id }, { avatarFileId: null });
      if (before) await manager.getRepository(UserAvatar).delete({ id: before, userId: request.user.id });
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.avatar_delete", targetType: "user", targetId: request.user.id, details: { before: { avatarFileId: before }, after: { avatarFileId: null } } });
    });
    return { avatarFileId: null };
  }

  @Post("change-password")
  async changePassword(@Body() dto: ChangePasswordDto, @Req() request: AuthenticatedRequest) {
    const user = request.user;
    if (!await argon2.verify(user.passwordHash, dto.currentPassword))
      throw new BadRequestException("Current password is incorrect");
    const mustChangePassword = user.mustChangePassword;
    user.passwordHash = await argon2.hash(dto.newPassword);
    user.mustChangePassword = false;
    user.refreshTokenHash = null;
    await this.db.getRepository(User).save(user);
    await this.db.getRepository(AuthSession).createQueryBuilder().update()
      .set({ revokedAt: new Date(), refreshTokenHash: null })
      .where("user_id = :userId AND id != :sessionId", { userId: user.id, sessionId: request.sessionId ?? "00000000-0000-0000-0000-000000000000" }).execute();
    await this.db.getRepository(AuditLog).save({ actorId: user.id, action: "user.change_password", targetType: "user", targetId: user.id, details: { before: { mustChangePassword }, after: { mustChangePassword: false } } });
    return { success: true };
  }

  @Get("sessions")
  async sessions(@Req() request: AuthenticatedRequest) {
    const sessions = await this.db.getRepository(AuthSession).find({ where: { userId: request.user.id, revokedAt: IsNull() }, order: { createdAt: "DESC" } });
    return sessions.map(({ id, ip, userAgent, lastUsedAt, createdAt }) => ({ id, ip, userAgent, lastUsedAt, createdAt, current: id === request.sessionId }));
  }

  @Delete("sessions/:id")
  async revokeSession(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    const repo = this.db.getRepository(AuthSession);
    const session = await repo.findOneBy({ id, userId: request.user.id });
    if (!session) throw new NotFoundException("Session not found");
    await repo.update({ id }, { revokedAt: new Date(), refreshTokenHash: null });
    await this.db.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.self_revoke_session", targetType: "user", targetId: request.user.id, details: { before: { sessionId: id, revoked: false }, after: { sessionId: id, revoked: true } } });
    return { revoked: true };
  }

  @Delete("telegram-link")
  async unlinkTelegram(@Req() request: AuthenticatedRequest) {
    const before = request.user.telegramUserId;
    await this.db.transaction(async (manager) => {
      await manager.getRepository(TelegramLink).delete({ userId: request.user.id });
      await manager.getRepository(User).update({ id: request.user.id }, { telegramUserId: null });
      await manager.getRepository(AuditLog).save({ actorId: request.user.id, action: "user.self_telegram_unlink", targetType: "user", targetId: request.user.id, details: { before: { telegramUserId: before }, after: { telegramUserId: null } } });
    });
    return { telegramUserId: null };
  }

  @Delete()
  async deleteAccount(@Body() dto: DeleteMeDto, @Req() request: AuthenticatedRequest) {
    if (!await argon2.verify(request.user.passwordHash, dto.password))
      throw new BadRequestException("Password is incorrect");
    return this.db.transaction(async (manager) => {
      await manager.query("SELECT pg_advisory_xact_lock($1)", [7253202]);
      const repo = manager.getRepository(User);
      const user = await repo.findOneBy({ id: request.user.id });
      if (!user) throw new NotFoundException("User not found");
      if (user.role === UserRole.Admin && user.status === UserStatus.Active &&
        await repo.countBy({ role: UserRole.Admin, status: UserStatus.Active }) <= 1)
        throw new BadRequestException("Last admin cannot delete account");
      user.refreshTokenHash = null;
      user.authTokenVersion += 1;
      await repo.save(user);
      await manager.getRepository(AuthSession).update({ userId: user.id }, { revokedAt: new Date(), refreshTokenHash: null });
      await repo.softDelete(user.id);
      await manager.getRepository(AuditLog).save({ actorId: user.id, action: "user.self_delete", targetType: "user", targetId: user.id, details: { before: { deleted: false }, after: { deleted: true } } });
      return { deleted: true };
    });
  }
}
