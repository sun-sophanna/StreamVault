import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import {
  BulkDeleteDto,
  BulkMoveDto,
  FileQueryDto,
  UpdateFileDto,
} from "./files.dto";
import { FilesService } from "./files.service";
import { AuditInterceptor } from "../audit/audit.interceptor";

@ApiTags("files")
@ApiBearerAuth()
@Controller("files")
@Roles(UserRole.Admin, UserRole.Editor)
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class FilesController {
  constructor(@Inject(FilesService) private readonly files: FilesService) {}

  @Get()
  list(@Query() query: FileQueryDto) {
    return this.files.list(query);
  }

  @Get(":id")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.files.get(id);
  }

  @Get("inbox")
  inbox(@Query("page") page?: string) {
    const parsed = page ? Number(page) : 1;
    if (!Number.isSafeInteger(parsed) || parsed < 1) return this.files.inbox(1);
    return this.files.inbox(parsed);
  }

  @Post("bulk/move")
  @HttpCode(200)
  bulkMove(@Body() dto: BulkMoveDto) {
    return this.files.bulkMove(dto.ids, dto.folderId ?? null);
  }

  @Post("bulk/delete")
  @HttpCode(200)
  bulkDelete(@Body() dto: BulkDeleteDto) {
    return this.files.bulkDelete(dto.ids);
  }

  @Patch(":id")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateFileDto) {
    return this.files.update(id, dto);
  }

  @Delete(":id")
  @HttpCode(204)
  delete(@Param("id", ParseUUIDPipe) id: string) {
    return this.files.delete(id);
  }
}
