import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { DataSource, Not, IsNull } from "typeorm";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { FileEntity } from "../files/file.entity";
import { Media } from "../media/media.entities";
import { AuditInterceptor } from "../audit/audit.interceptor";

@ApiTags("trash")
@ApiBearerAuth()
@Controller("admin/trash")
@Roles(UserRole.Admin, UserRole.Editor)
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class TrashController {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}
  @Get()
  async list() {
    const [files, media] = await Promise.all([
      this.db.getRepository(FileEntity).find({
        withDeleted: true,
        where: { deletedAt: Not(IsNull()) },
        order: { deletedAt: "DESC" },
        take: 100,
      }),
      this.db.getRepository(Media).find({
        withDeleted: true,
        where: { deletedAt: Not(IsNull()) },
        order: { deletedAt: "DESC" },
        take: 100,
      }),
    ]);
    return { files, media };
  }
  @Post(":kind/:id/restore")
  async restore(
    @Param("kind") kind: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    if (kind !== "files" && kind !== "media")
      throw new BadRequestException("Invalid trash type");
    const repo =
      kind === "files"
        ? this.db.getRepository(FileEntity)
        : this.db.getRepository(Media);
    const item = await repo.findOne({ where: { id }, withDeleted: true });
    if (!item || !item.deletedAt)
      throw new NotFoundException("Trash item not found");
    await repo.restore(id);
    return { restored: true };
  }
}
