import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards, UseInterceptors } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AuditInterceptor } from "../audit/audit.interceptor";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionsGuard } from "../auth/permissions.guard";
import { RequirePermissions } from "../auth/require-permissions.decorator";
import { UploadService } from "../files/upload.service";
import { AlbumsAdminService } from "./albums.admin.service";
import { AddAlbumItemsDto, AdminAlbumListDto, AlbumCaptionDto, AlbumUploadDto, ReorderAlbumItemsDto, SaveAlbumCategoryDto, SaveAlbumDto, SaveAlbumModelDto } from "./albums.admin.dto";

@ApiTags("admin albums")
@ApiBearerAuth()
@Controller("admin/albums")
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions("albums.manage")
@UseInterceptors(AuditInterceptor)
export class AlbumsAdminController {
  constructor(
    @Inject(AlbumsAdminService) private readonly albums: AlbumsAdminService,
    @Inject(UploadService) private readonly uploads: UploadService,
  ) {}

  @Get("models") models(@Query() query: AdminAlbumListDto) { return this.albums.models(query); }
  @Post("models") createModel(@Body() dto: SaveAlbumModelDto) { return this.albums.createModel(dto); }
  @Patch("models/:id") updateModel(@Param("id", ParseUUIDPipe) id: string, @Body() dto: SaveAlbumModelDto) { return this.albums.updateModel(id, dto); }
  @Delete("models/:id") @HttpCode(204) deleteModel(@Param("id", ParseUUIDPipe) id: string) { return this.albums.deleteModel(id); }

  @Get("categories") categories(@Query() query: AdminAlbumListDto) { return this.albums.categories(query); }
  @Post("categories") createCategory(@Body() dto: SaveAlbumCategoryDto) { return this.albums.createCategory(dto); }
  @Patch("categories/:id") updateCategory(@Param("id", ParseUUIDPipe) id: string, @Body() dto: SaveAlbumCategoryDto) { return this.albums.updateCategory(id, dto); }
  @Delete("categories/:id") @HttpCode(204) deleteCategory(@Param("id", ParseUUIDPipe) id: string) { return this.albums.deleteCategory(id); }

  @Get() list(@Query() query: AdminAlbumListDto) { return this.albums.list(query); }
  @Post() create(@Body() dto: SaveAlbumDto) { return this.albums.create(dto); }
  @Get(":id") detail(@Param("id", ParseUUIDPipe) id: string) { return this.albums.detail(id); }
  @Patch(":id") update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: SaveAlbumDto) { return this.albums.update(id, dto); }
  @Delete(":id") @HttpCode(204) delete(@Param("id", ParseUUIDPipe) id: string) { return this.albums.delete(id); }

  @Post(":id/items") addItems(@Param("id", ParseUUIDPipe) id: string, @Body() dto: AddAlbumItemsDto) { return this.albums.addItems(id, dto); }
  @Patch(":id/items/reorder") reorder(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ReorderAlbumItemsDto) { return this.albums.reorder(id, dto); }
  @Patch(":id/items/:itemId/caption") caption(@Param("id", ParseUUIDPipe) id: string, @Param("itemId", ParseUUIDPipe) itemId: string, @Body() dto: AlbumCaptionDto) { return this.albums.caption(id, itemId, dto); }
  @Post(":id/items/:itemId/cover") cover(@Param("id", ParseUUIDPipe) id: string, @Param("itemId", ParseUUIDPipe) itemId: string) { return this.albums.cover(id, itemId); }
  @Delete(":id/items/:itemId") removeItem(@Param("id", ParseUUIDPipe) id: string, @Param("itemId", ParseUUIDPipe) itemId: string) { return this.albums.removeItem(id, itemId); }
  @Post(":id/items/:itemId/undo") undoItem(@Param("id", ParseUUIDPipe) id: string, @Param("itemId", ParseUUIDPipe) itemId: string) { return this.albums.undoItem(id, itemId); }

  @Post(":id/uploads")
  async createUpload(@Param("id", ParseUUIDPipe) id: string, @Body() dto: AlbumUploadDto, @Req() request: AuthenticatedRequest) {
    await this.albums.detail(id);
    return this.uploads.create({ ...dto, albumId: id }, request.user.id);
  }
}
