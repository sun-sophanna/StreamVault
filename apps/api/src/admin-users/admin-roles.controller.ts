import {
  BadRequestException, Body, Controller, Delete, ForbiddenException, Get,
  Inject, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS, type Permission } from "@streamvault/shared";
import { ArrayUnique, IsArray, IsIn, IsOptional, IsString, Length, Matches } from "class-validator";
import { DataSource } from "typeorm";
import { AuditService } from "../audit/audit.service";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionService } from "../auth/permission.service";
import { PermissionsGuard } from "../auth/permissions.guard";
import { RequirePermissions } from "../auth/require-permissions.decorator";
import { Role } from "../users/role.entity";
import { User } from "../users/user.entity";

class RoleDto {
  @IsString() @Length(2, 80) @Matches(/^[a-z][a-z0-9_-]*$/)
  name!: string;
  @IsString() @Length(0, 500) description!: string;
  @IsArray() @ArrayUnique() @IsIn(PERMISSIONS, { each: true })
  permissions!: Permission[];
}

class UpdateRoleDto {
  @IsOptional() @IsString() @Length(2, 80) @Matches(/^[a-z][a-z0-9_-]*$/)
  name?: string;
  @IsOptional() @IsString() @Length(0, 500) description?: string;
  @IsOptional() @IsArray() @ArrayUnique() @IsIn(PERMISSIONS, { each: true })
  permissions?: Permission[];
}

@ApiTags("admin-roles")
@ApiBearerAuth()
@Controller("admin/roles")
@RequirePermissions("roles.manage")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminRolesController {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(PermissionService) private readonly permissionService: PermissionService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async listWithCounts() {
    const roles = await this.db.getRepository(Role).find({ order: { isSystem: "DESC", name: "ASC" } });
    const counts = await this.db.getRepository(User).createQueryBuilder("user")
      .select("user.role_id", "roleId").addSelect("COUNT(*)", "count")
      .where("user.role_id IS NOT NULL").groupBy("user.role_id")
      .getRawMany<{ roleId: string; count: string }>();
    const countByRole = new Map(counts.map((row) => [row.roleId, Number(row.count)]));
    return roles.map((role) => ({ ...role, userCount: countByRole.get(role.id) ?? 0 }));
  }

  @Get()
  list() { return this.listWithCounts(); }

  private async ensureGrantAllowed(actor: User, permissions: Permission[]) {
    const owned = await this.permissionService.forUser(actor);
    if (!permissions.every((permission) => owned.includes(permission)))
      throw new ForbiddenException("Cannot grant permissions you do not have");
  }

  @Post()
  async create(@Body() dto: RoleDto, @Req() request: AuthenticatedRequest) {
    await this.ensureGrantAllowed(request.user, dto.permissions);
    const repo = this.db.getRepository(Role);
    if (await repo.existsBy({ name: dto.name })) throw new BadRequestException("Role already exists");
    const role = await repo.save(repo.create({ ...dto, isSystem: false }));
    await this.audit.record(request.user.id, "role.create", "role", role.id, { before: null, after: role });
    return role;
  }

  @Patch(":id")
  async update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateRoleDto, @Req() request: AuthenticatedRequest) {
    const repo = this.db.getRepository(Role);
    const role = await repo.findOneBy({ id });
    if (!role) throw new NotFoundException("Role not found");
    if (role.isSystem) throw new BadRequestException("System roles are read-only");
    if (dto.permissions) await this.ensureGrantAllowed(request.user, dto.permissions);
    const before = { ...role };
    if (dto.name !== undefined) role.name = dto.name;
    if (dto.description !== undefined) role.description = dto.description;
    if (dto.permissions !== undefined) role.permissions = dto.permissions;
    await repo.save(role);
    await this.audit.record(request.user.id, "role.update", "role", id, { before, after: role });
    return role;
  }

  @Delete(":id")
  async remove(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    const repo = this.db.getRepository(Role);
    const role = await repo.findOneBy({ id });
    if (!role) throw new NotFoundException("Role not found");
    if (role.isSystem) throw new BadRequestException("System roles cannot be deleted");
    if (await this.db.getRepository(User).existsBy({ roleId: id }))
      throw new BadRequestException("Role is in use");
    await repo.remove(role);
    await this.audit.record(request.user.id, "role.delete", "role", id, { before: role, after: null });
    return { deleted: true };
  }
}
