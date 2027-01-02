import { Body, ConflictException, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards, UseInterceptors } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AuditInterceptor } from "../audit/audit.interceptor";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionsGuard } from "../auth/permissions.guard";
import { RequirePermissions } from "../auth/require-permissions.decorator";
import { UploadService } from "../files/upload.service";
import { AlbumsAdminService } from "./albums.admin.service";
import { AddAlbumItemsDto, AdminAlbumListDto, AlbumCaptionDto, AlbumUploadDto, ReorderAlbumItemsDto, SaveAlbumCategoryDto, SaveAlbumDto, SaveAlbumModelDto, TelegramSyncActionDto } from "./albums.admin.dto";
import { TelegramSyncQueue } from "./telegram-sync.queue";
import { TelegramSyncService } from "./telegram-sync.service";
import { AlbumEntity, AlbumItem, AlbumModel } from "./album.entities";
import { DataSource } from "typeorm";
import { SettingsService } from "../settings/settings.service";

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
    @Inject(TelegramSyncQueue) private readonly telegramQueue: TelegramSyncQueue,
    @Inject(TelegramSyncService) private readonly telegramSync: TelegramSyncService,
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  @Get("models") models(@Query() query: AdminAlbumListDto) { return this.albums.models(query); }
  @Post("models") createModel(@Body() dto: SaveAlbumModelDto, @Req() request: AuthenticatedRequest) { return this.albums.createModel(dto, request.user.id); }
  @Patch("models/:id") updateModel(@Param("id", ParseUUIDPipe) id: string, @Body() dto: SaveAlbumModelDto, @Req() request: AuthenticatedRequest) { return this.albums.updateModel(id, dto, request.user.id); }
  @Delete("models/:id") @HttpCode(204) deleteModel(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) { return this.albums.deleteModel(id, request.user.id); }

  @Get("telegram/folders") telegramFolders() { return this.telegramSync.modelFolders(); }

  @Post("models/:id/telegram/sync")
  async syncModel(@Param("id", ParseUUIDPipe) id: string, @Body() dto: TelegramSyncActionDto, @Req() request: AuthenticatedRequest) {
    const model = await this.db.getRepository(AlbumModel).findOneByOrFail({ id });
    const options = (await this.settings.publicConfig()).groups.telegramSync;
    if (!options.enabled && !model?.telegramChatId) throw new ConflictException("Enable Telegram sync in site settings first");
    if (model.contentRating === "mature" && !options.syncMature && !dto.confirmMature) throw new ConflictException("Confirm mature content before syncing to Telegram");
    await this.db.getRepository(AlbumModel).update(id, { telegramSyncEnabled: true, telegramSyncStatus: "pending", telegramSyncError: null });
    return this.telegramQueue.enqueue("sync-model", id, request.user.id, Boolean(dto.confirmMature || model.telegramChatId));
  }

  @Post("models/:id/telegram/pull")
  async pullModel(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    await this.db.getRepository(AlbumModel).findOneByOrFail({ id });
    const albums = await this.db.getRepository(AlbumEntity).findBy({ modelId: id, telegramSyncEnabled: true });
    return { jobs: await Promise.all(albums.map((album) => this.telegramQueue.enqueue("pull-album", album.id, request.user.id))) };
  }

  @Get("telegram/jobs/:jobId")
  telegramJob(@Param("jobId") jobId: string) { return this.telegramQueue.status(jobId); }

  @Get("categories") categories(@Query() query: AdminAlbumListDto) { return this.albums.categories(query); }
  @Post("categories") createCategory(@Body() dto: SaveAlbumCategoryDto) { return this.albums.createCategory(dto); }
  @Patch("categories/:id") updateCategory(@Param("id", ParseUUIDPipe) id: string, @Body() dto: SaveAlbumCategoryDto) { return this.albums.updateCategory(id, dto); }
  @Delete("categories/:id") @HttpCode(204) deleteCategory(@Param("id", ParseUUIDPipe) id: string) { return this.albums.deleteCategory(id); }

  @Get() list(@Query() query: AdminAlbumListDto) { return this.albums.list(query); }
  @Post() create(@Body() dto: SaveAlbumDto, @Req() request: AuthenticatedRequest) { return this.albums.create(dto, request.user.id); }
  @Get(":id") detail(@Param("id", ParseUUIDPipe) id: string) { return this.albums.detail(id); }
  @Patch(":id") update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: SaveAlbumDto, @Req() request: AuthenticatedRequest) { return this.albums.update(id, dto, request.user.id); }
  @Delete(":id") @HttpCode(204) delete(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) { return this.albums.delete(id, request.user.id); }

  @Post(":id/telegram/sync")
  async syncAlbum(@Param("id", ParseUUIDPipe) id: string, @Body() dto: TelegramSyncActionDto, @Req() request: AuthenticatedRequest) {
    const album = await this.db.getRepository(AlbumEntity).findOneByOrFail({ id });
    const options = (await this.settings.publicConfig()).groups.telegramSync;
    const model = await this.db.getRepository(AlbumModel).findOneBy({ id: album.modelId });
    if (!options.enabled && !model?.telegramChatId) throw new ConflictException("Enable Telegram sync in site settings first");
    if (album.rating === "mature" && !options.syncMature && !dto.confirmMature) throw new ConflictException("Confirm mature content before syncing to Telegram");
    await this.db.getRepository(AlbumEntity).update(id, { telegramSyncEnabled: true, telegramSyncStatus: "pending", telegramSyncError: null });
    const job = await this.telegramQueue.enqueue("sync-album", id, request.user.id, Boolean(dto.confirmMature || model?.telegramChatId));
    const items = await this.db.getRepository(AlbumItem).findBy({ albumId: id });
    if (items.length) await this.telegramQueue.enqueue("upload-items", id, request.user.id, true, items.map((item) => item.id));
    return job;
  }

  @Post(":id/telegram/pull")
  async pullAlbum(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    const album = await this.db.getRepository(AlbumEntity).findOneByOrFail({ id });
    if (!album.telegramTopicId) throw new ConflictException("Sync the album topic first");
    return this.telegramQueue.enqueue("pull-album", id, request.user.id);
  }

  @Post(":id/items") addItems(@Param("id", ParseUUIDPipe) id: string, @Body() dto: AddAlbumItemsDto) { return this.albums.addItems(id, dto); }
  @Patch(":id/items/reorder") reorder(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ReorderAlbumItemsDto) { return this.albums.reorder(id, dto); }
  @Patch(":id/items/:itemId/caption") caption(@Param("id", ParseUUIDPipe) id: string, @Param("itemId", ParseUUIDPipe) itemId: string, @Body() dto: AlbumCaptionDto) { return this.albums.caption(id, itemId, dto); }
  @Post(":id/items/:itemId/cover") cover(@Param("id", ParseUUIDPipe) id: string, @Param("itemId", ParseUUIDPipe) itemId: string) { return this.albums.cover(id, itemId); }
  @Delete(":id/items/:itemId") removeItem(@Param("id", ParseUUIDPipe) id: string, @Param("itemId", ParseUUIDPipe) itemId: string, @Req() request: AuthenticatedRequest) { return this.albums.removeItem(id, itemId, request.user.id); }
  @Post(":id/items/:itemId/undo") undoItem(@Param("id", ParseUUIDPipe) id: string, @Param("itemId", ParseUUIDPipe) itemId: string) { return this.albums.undoItem(id, itemId); }

  @Post(":id/uploads")
  async createUpload(@Param("id", ParseUUIDPipe) id: string, @Body() dto: AlbumUploadDto, @Req() request: AuthenticatedRequest) {
    const album = await this.albums.detail(id);
    const options = (await this.settings.publicConfig()).groups.telegramSync;
    if ((album.model?.telegramChatId || album.telegramSyncEnabled || album.telegramTopicId) && !dto.overrideDestination) {
      if (!album.model?.telegramChatId || !album.telegramTopicId || album.telegramTopicId <= 1) throw new ConflictException("Telegram album topic is not ready yet");
      return this.uploads.create({ ...dto, albumId: id, destinationChatId: album.model.telegramChatId,
        topicId: album.telegramTopicId, keepOriginal: options.sendAs === "document" }, request.user.id);
    }
    return this.uploads.create({ ...dto, albumId: id }, request.user.id);
  }
}
