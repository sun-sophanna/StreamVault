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
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@streamvault/shared";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { CreateFolderDto, FolderQueryDto, UpdateFolderDto } from "./files.dto";
import { FoldersService } from "./folders.service";

@ApiTags("folders")
@ApiBearerAuth()
@Controller("folders")
@Roles(UserRole.Admin, UserRole.Editor)
@UseGuards(JwtAuthGuard, RolesGuard)
export class FoldersController {
  constructor(
    @Inject(FoldersService) private readonly folders: FoldersService,
  ) {}

  @Post()
  create(@Body() dto: CreateFolderDto, @Req() request: AuthenticatedRequest) {
    return this.folders.create(dto, request.user.id);
  }

  @Get()
  list(@Query() query: FolderQueryDto) {
    return this.folders.list(query.parentId, query.all === "true");
  }

  @Patch(":id")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateFolderDto) {
    return this.folders.update(id, dto);
  }

  @Delete(":id")
  @HttpCode(204)
  delete(
    @Param("id", ParseUUIDPipe) id: string,
    @Query("force") force?: string,
  ) {
    return this.folders.delete(id, force === "true");
  }
}
