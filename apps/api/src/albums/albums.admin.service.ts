import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { FileStatus } from "@streamvault/shared";
import { DataSource, In } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { UploadSession } from "../files/upload-session.entity";
import { AlbumCategory, AlbumCategoryMap, AlbumEntity, AlbumItem, AlbumModel } from "./album.entities";
import { AddAlbumItemsDto, AdminAlbumListDto, AlbumCaptionDto, ReorderAlbumItemsDto, SaveAlbumCategoryDto, SaveAlbumDto, SaveAlbumModelDto } from "./albums.admin.dto";
import { AlbumImageVariantsQueue } from "./album-image-variants.queue";
import { TelegramSyncQueue } from "./telegram-sync.queue";
import { SettingsService } from "../settings/settings.service";
import { AuditService } from "../audit/audit.service";
import { TelegramSyncService } from "./telegram-sync.service";

export function assertFullAlbumItemOrder(activeIds: string[], requestedIds: string[]): void {
  if (activeIds.length !== requestedIds.length || new Set(requestedIds).size !== requestedIds.length || requestedIds.some((id) => !activeIds.includes(id)))
    throw new BadRequestException("The full active item order is required");
}

@Injectable()
export class AlbumsAdminService {
  constructor(@Inject(DataSource) private readonly db: DataSource,
    @Inject(AlbumImageVariantsQueue) private readonly variants: AlbumImageVariantsQueue,
    @Inject(TelegramSyncQueue) private readonly telegramQueue: TelegramSyncQueue,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(TelegramSyncService) private readonly telegramSync: TelegramSyncService) {}

  private async syncOptions() { return (await this.settings.publicConfig()).groups.telegramSync; }

  async list(query: AdminAlbumListDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const builder = this.db.getRepository(AlbumEntity).createQueryBuilder("album");
    if (query.status) builder.andWhere("album.status=:status", { status: query.status });
    if (query.q) builder.andWhere("(album.slug ILIKE :q OR album.title->>'en' ILIKE :q OR album.title->>'km' ILIKE :q)", { q: `%${query.q}%` });
    const [items, total] = await builder.orderBy("album.createdAt", "DESC").skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }
  async models(query: AdminAlbumListDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const builder = this.db.getRepository(AlbumModel).createQueryBuilder("model");
    if (query.status) builder.andWhere("model.status=:status", { status: query.status });
    if (query.q) builder.andWhere("(model.slug ILIKE :q OR model.name->>'en' ILIKE :q OR model.name->>'km' ILIKE :q)", { q: `%${query.q}%` });
    const [items, total] = await builder.orderBy("model.createdAt", "DESC").skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }
  async categories(query: AdminAlbumListDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const builder = this.db.getRepository(AlbumCategory).createQueryBuilder("category");
    if (query.status) builder.andWhere("category.status=:status", { status: query.status });
    if (query.q) builder.andWhere("(category.slug ILIKE :q OR category.name->>'en' ILIKE :q OR category.name->>'km' ILIKE :q)", { q: `%${query.q}%` });
    const [items, total] = await builder.orderBy("category.createdAt", "DESC").skip((page - 1) * limit).take(limit).getManyAndCount();
    return { items, total, page, limit };
  }

  async createModel(dto: SaveAlbumModelDto, actorId?: string) {
    await this.requireImage(dto.avatarFileId);
    await this.requireImage(dto.coverFileId);
    const options = await this.syncOptions();
    const enabled = (dto.contentRating ?? "general") === "mature" && !options.syncMature ? false :
      dto.telegramSyncEnabled ?? options.enabled;
    const model = await this.db.getRepository(AlbumModel).save(this.db.getRepository(AlbumModel).create({ ...dto,
      avatarFileId: dto.avatarFileId ?? null, coverFileId: dto.coverFileId ?? null, telegramSyncEnabled: enabled,
      telegramFolderId: dto.telegramFolderId ?? null, telegramArchive: dto.telegramArchive ?? true,
      telegramSyncStatus: enabled ? "pending" : "off" }));
    if (enabled && options.enabled) await this.telegramQueue.enqueue("sync-model", model.id, actorId ?? null);
    return model;
  }
  async updateModel(id: string, dto: SaveAlbumModelDto, actorId?: string) {
    const model = await this.db.getRepository(AlbumModel).findOneBy({ id });
    if (!model) throw new NotFoundException("Model not found");
    await this.requireImage(dto.avatarFileId);
    await this.requireImage(dto.coverFileId);
    const options = await this.syncOptions();
    const requested = dto.telegramSyncEnabled ?? model.telegramSyncEnabled;
    const enabled = (dto.contentRating ?? model.contentRating) === "mature" && !options.syncMature && !model.telegramSyncEnabled ? false : requested;
    const folderId = dto.telegramFolderId === undefined ? model.telegramFolderId : dto.telegramFolderId;
    const changed = model.name.en !== dto.name.en || model.name.km !== dto.name.km || model.bio.en !== dto.bio.en || model.bio.km !== dto.bio.km || model.avatarFileId !== (dto.avatarFileId ?? null) || model.coverFileId !== (dto.coverFileId ?? null) || model.telegramFolderId !== folderId || model.telegramArchive !== (dto.telegramArchive ?? model.telegramArchive) || model.contentRating !== (dto.contentRating ?? model.contentRating) || (!model.telegramSyncEnabled && enabled);
    const saved = await this.db.getRepository(AlbumModel).save({ ...model, ...dto, avatarFileId: dto.avatarFileId ?? null,
      coverFileId: dto.coverFileId ?? null, telegramFolderId: folderId,
      telegramArchive: dto.telegramArchive ?? model.telegramArchive, telegramSyncEnabled: enabled,
      telegramSyncStatus: enabled ? changed ? "pending" : model.telegramSyncStatus : "off" });
    if (enabled && changed && options.enabled) await this.telegramQueue.enqueue("sync-model", id, actorId ?? null);
    return saved;
  }
  async deleteModel(id: string, actorId?: string) {
    if (await this.db.getRepository(AlbumEntity).existsBy({ modelId: id })) throw new ConflictException("Model has albums");
    const model = await this.db.getRepository(AlbumModel).findOneBy({ id });
    if (model && actorId) await this.audit.record(actorId, "albums.telegram.unlink_model", "album_model", id,
      { chatId: model.telegramChatId, cardMessageId: model.telegramCardMessageId });
    const result = await this.db.getRepository(AlbumModel).softDelete(id);
    if (!result.affected) throw new NotFoundException("Model not found");
  }
  async createCategory(dto: SaveAlbumCategoryDto) {
    await this.requireImage(dto.coverFileId);
    return this.db.getRepository(AlbumCategory).save(this.db.getRepository(AlbumCategory).create({ ...dto, coverFileId: dto.coverFileId ?? null }));
  }
  async updateCategory(id: string, dto: SaveAlbumCategoryDto) {
    const category = await this.db.getRepository(AlbumCategory).findOneBy({ id });
    if (!category) throw new NotFoundException("Category not found");
    await this.requireImage(dto.coverFileId);
    return this.db.getRepository(AlbumCategory).save({ ...category, ...dto, coverFileId: dto.coverFileId ?? null });
  }
  async deleteCategory(id: string) {
    // Category links stay for audit and possible restore. Public queries exclude
    // soft-deleted categories; detail filters them from editable selections.
    const result = await this.db.getRepository(AlbumCategory).softDelete(id);
    if (!result.affected) throw new NotFoundException("Category not found");
  }

  async detail(id: string) {
    const album = await this.requireAlbum(id);
    const [model, categories, items, uploads] = await Promise.all([
      this.db.getRepository(AlbumModel).findOneBy({ id: album.modelId }),
      this.db.getRepository(AlbumCategoryMap).findBy({ albumId: id }),
      this.db.getRepository(AlbumItem).find({ where: { albumId: id }, order: { sortOrder: "ASC", id: "ASC" } }),
      this.db.getRepository(UploadSession).find({ where: { albumId: id }, order: { createdAt: "DESC" }, take: 50 }),
    ]);
    const activeCategories = categories.length ? await this.db.getRepository(AlbumCategory).findBy({ id: In(categories.map((row) => row.categoryId)) }) : [];
    const activeIds = new Set(activeCategories.map((category) => category.id));
    return { ...album, model, categoryIds: categories.filter((row) => activeIds.has(row.categoryId)).map((row) => row.categoryId), items, uploads: uploads.map((session) => ({ id: session.id, name: session.name, status: session.status, receivedBytes: Number(session.receivedBytes), size: Number(session.size), fileId: session.fileId, duplicateFileId: session.duplicateFileId, createdAt: session.createdAt })) };
  }
  async create(dto: SaveAlbumDto, actorId?: string) {
    await this.validateMetadata(dto);
    if (dto.status === "published" || dto.status === "scheduled") throw new BadRequestException("Add an item before publishing");
    const options = await this.syncOptions();
    const model = await this.db.getRepository(AlbumModel).findOneByOrFail({ id: dto.modelId });
    const enabled = dto.rating === "mature" && !options.syncMature ? false :
      dto.telegramSyncEnabled ?? (Boolean(model.telegramChatId) || options.enabled && model.telegramSyncEnabled);
    const created = await this.db.transaction(async (manager) => {
      const album = await manager.getRepository(AlbumEntity).save(manager.getRepository(AlbumEntity).create({
        ...dto, albumDate: dto.albumDate ?? null, publishAt: dto.publishAt ? new Date(dto.publishAt) : null,
        publishedAt: dto.status === "published" ? new Date() : null, coverFileId: null,
        telegramSyncEnabled: enabled, telegramSyncStatus: enabled ? "pending" : "off",
      }));
      if (dto.categoryIds.length) await manager.getRepository(AlbumCategoryMap).save(dto.categoryIds.map((categoryId) => ({ albumId: album.id, categoryId })));
      return album;
    });
    if (dto.categoryIds.length && model.telegramSyncEnabled && options.enabled) {
      await this.db.getRepository(AlbumModel).update(model.id, { telegramSyncStatus: "pending" });
      await this.telegramQueue.enqueue("sync-model", model.id, actorId ?? null);
    }
    if (enabled && (options.enabled || model.telegramChatId)) await this.telegramQueue.enqueue("sync-album", created.id, actorId ?? null, true);
    return created;
  }
  async update(id: string, dto: SaveAlbumDto, actorId?: string) {
    await this.validateMetadata(dto);
    const result = await this.db.transaction(async (manager) => {
      const repo = manager.getRepository(AlbumEntity);
      const album = await repo.findOne({ where: { id }, lock: { mode: "pessimistic_write" } });
      if (!album) throw new NotFoundException("Album not found");
      if ((dto.status === "published" || dto.status === "scheduled") && !await manager.getRepository(AlbumItem).existsBy({ albumId: id })) throw new BadRequestException("Add an item before publishing");
      if (dto.rating === "mature" && (dto.status === "published" || dto.status === "scheduled") && album.status !== "published" && !(dto.rightsConfirmed ?? album.rightsConfirmed))
        throw new BadRequestException("Confirm rights and consent before publishing a mature album");
      const requested = dto.telegramSyncEnabled ?? album.telegramSyncEnabled;
      const options = await this.syncOptions();
      const enabled = dto.rating === "mature" && !options.syncMature && !album.telegramSyncEnabled ? false : requested;
      const oldCategories = await manager.getRepository(AlbumCategoryMap).findBy({ albumId: id });
      const categoryChanged = oldCategories.length !== dto.categoryIds.length || oldCategories.some((row) => !dto.categoryIds.includes(row.categoryId));
      const changed = album.title.en !== dto.title.en || album.title.km !== dto.title.km || album.description.en !== dto.description.en || album.description.km !== dto.description.km || album.albumDate !== (dto.albumDate ?? null) || album.rating !== dto.rating || categoryChanged || (!album.telegramSyncEnabled && enabled);
      const updated = await repo.save({ ...album, ...dto, albumDate: dto.albumDate ?? null,
        publishAt: dto.publishAt ? new Date(dto.publishAt) : null,
        publishedAt: dto.status === "published" ? album.publishedAt ?? new Date() : album.publishedAt,
        telegramSyncEnabled: enabled, telegramSyncStatus: enabled ? changed ? "pending" : album.telegramSyncStatus : "off" });
      await manager.getRepository(AlbumCategoryMap).delete({ albumId: id });
      if (dto.categoryIds.length) await manager.getRepository(AlbumCategoryMap).save(dto.categoryIds.map((categoryId) => ({ albumId: id, categoryId })));
      return { updated, changed, enabled, categoryChanged };
    });
    const options = await this.syncOptions();
    const linkedModel = await this.db.getRepository(AlbumModel).findOneBy({ id: result.updated.modelId });
    if (result.enabled && result.changed && (options.enabled || linkedModel?.telegramChatId))
      await this.telegramQueue.enqueue("sync-album", id, actorId ?? null, Boolean(linkedModel?.telegramChatId));
    if (result.categoryChanged && options.enabled) {
      const model = await this.db.getRepository(AlbumModel).findOneBy({ id: result.updated.modelId });
      if (model?.telegramSyncEnabled) {
        await this.db.getRepository(AlbumModel).update(model.id, { telegramSyncStatus: "pending" });
        await this.telegramQueue.enqueue("sync-model", model.id, actorId ?? null);
      }
    }
    return result.updated;
  }
  async delete(id: string, actorId?: string) {
    const album = await this.requireAlbum(id);
    const model = await this.db.getRepository(AlbumModel).findOneByOrFail({ id: album.modelId });
    const items = await this.db.getRepository(AlbumItem).findBy({ albumId: id });
    for (const item of items) {
      if (!await this.albumOwnsFile(album, item) || item.telegramTopicId === album.telegramTopicId && album.telegramTopicId) continue;
      if (!await this.itemIsShared(item, true)) await this.telegramSync.deleteItemMessage(album, item, model);
    }
    await this.telegramSync.deleteAlbumTopic(album, model);
    if (actorId) await this.audit.record(actorId, "albums.telegram.unlink_album", "album", id,
      { topicId: album.telegramTopicId, cardMessageId: album.telegramCardMessageId });
    const result = await this.db.getRepository(AlbumEntity).softDelete(id);
    if (!result.affected) throw new NotFoundException("Album not found");
    await this.db.getRepository(AlbumItem).softDelete({ albumId: id });
    for (const item of items) if (await this.albumOwnsFile(album, item))
      await this.softRemoveItemFiles(item);
  }

  async addItems(id: string, dto: AddAlbumItemsDto) {
    const targetAlbum = await this.requireAlbum(id);
    const files = dto.fileIds.length ? await this.db.getRepository(FileEntity).findBy({ id: In(dto.fileIds) }) : [];
    if (files.length !== dto.fileIds.length || files.some((file) => file.status !== FileStatus.Ready || !/^(image|video)\//.test(file.mime)))
      throw new BadRequestException("Items must be ready image or video files");
    const result = await this.db.transaction(async (manager) => {
      const repo = manager.getRepository(AlbumItem);
      const existing = await repo.findBy({ albumId: id });
      let order = existing.reduce((highest, item) => Math.max(highest, item.sortOrder), -1) + 1;
      const created: AlbumItem[] = [];
      const duplicates: string[] = [];
      for (const fileId of dto.fileIds) {
        if (existing.some((item) => item.fileId === fileId)) { duplicates.push(fileId); continue; }
        const file = files.find((item) => item.id === fileId)!;
        const item = await repo.save(repo.create({ albumId: id, fileId, kind: file.mime.startsWith("image/") ? "image" : "video", sortOrder: order++,
          caption: { km: "", en: "" }, width: file.width, height: file.height, durationSec: file.durationSec,
          thumbnailFileId: file.thumbnailFileId, variant320FileId: null, variant720FileId: null, blurhash: file.metadata?.blurhash ?? null,
          contentRating: targetAlbum.rating, telegramChatId: file.originalChatId,
          telegramMessageId: file.originalMessageId ?? file.telegramMessageId,
          telegramUniqueId: file.telegramUniqueId }));
        created.push(item);
      }
      const album = await manager.getRepository(AlbumEntity).findOneBy({ id });
      const cover = created.find((item) => item.kind === "image");
      if (album && !album.coverFileId && cover) await manager.getRepository(AlbumEntity).update(id, { coverFileId: cover.fileId });
      return { items: created, duplicates };
    });
    for (const item of result.items) if (item.kind === "image") await this.variants.enqueue(item.id);
    if (result.items.length && (targetAlbum.telegramTopicId || targetAlbum.telegramSyncEnabled && (await this.syncOptions()).enabled))
      await this.telegramQueue.enqueue("upload-items", id, null, false, result.items.map((item) => item.id));
    return result;
  }
  async reorder(id: string, dto: ReorderAlbumItemsDto) {
    await this.requireAlbum(id);
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(AlbumItem);
      const items = await repo.findBy({ albumId: id });
      assertFullAlbumItemOrder(items.map((item) => item.id), dto.ids);
      for (const [sortOrder, itemId] of dto.ids.entries()) await repo.update({ id: itemId, albumId: id }, { sortOrder });
      return { ids: dto.ids };
    });
  }
  async caption(id: string, itemId: string, dto: AlbumCaptionDto) {
    const item = await this.requireItem(id, itemId);
    return this.db.getRepository(AlbumItem).save({ ...item, caption: dto.caption });
  }
  async cover(id: string, itemId: string) {
    const item = await this.requireItem(id, itemId);
    if (item.kind !== "image") throw new BadRequestException("Cover must be an image");
    await this.db.getRepository(AlbumEntity).update(id, { coverFileId: item.fileId });
    const album = await this.requireAlbum(id);
    if (album.telegramTopicId || album.telegramSyncEnabled && (await this.syncOptions()).enabled)
      await this.telegramQueue.enqueue("sync-album", id, null, Boolean(album.telegramTopicId));
    return { coverFileId: item.fileId };
  }
  async removeItem(id: string, itemId: string, actorId?: string) {
    const item = await this.requireItem(id, itemId);
    const album = await this.requireAlbum(id);
    const owned = await this.albumOwnsFile(album, item);
    if (owned) {
      const model = await this.db.getRepository(AlbumModel).findOneByOrFail({ id: album.modelId });
      const shared = await this.itemIsShared(item);
      if (!shared) await this.telegramSync.deleteItemMessage(album, item, model);
    }
    if (actorId) await this.audit.record(actorId, "albums.telegram.unlink_item", "album_item", itemId,
      { chatId: item.telegramChatId, topicId: item.telegramTopicId, messageId: item.telegramMessageId });
    await this.db.getRepository(AlbumItem).update(itemId, { telegramSoftRemoved: true });
    await this.db.getRepository(AlbumItem).softDelete(itemId);
    if (album.coverFileId === item.fileId) await this.db.getRepository(AlbumEntity).update(id, { coverFileId: null });
    if (owned) await this.softRemoveItemFiles(item);
    if (album.telegramTopicId || album.telegramSyncEnabled && (await this.syncOptions()).enabled)
      await this.telegramQueue.enqueue("sync-album", id, null, Boolean(album.telegramTopicId));
    return { id: itemId, undo: !owned };
  }
  async undoItem(id: string, itemId: string) {
    const repo = this.db.getRepository(AlbumItem);
    const item = await repo.createQueryBuilder("item").withDeleted().where("item.id=:itemId AND item.albumId=:id", { itemId, id }).getOne();
    if (!item) throw new NotFoundException("Album item not found");
    if (!await this.db.getRepository(FileEntity).existsBy({ id: item.fileId })) throw new ConflictException("The album file was removed from the library");
    if (await repo.existsBy({ albumId: id, fileId: item.fileId })) throw new ConflictException("File is already in this album");
    await repo.restore(itemId);
    await repo.update(itemId, { telegramSoftRemoved: false });
    return repo.findOneBy({ id: itemId });
  }
  private async albumOwnsFile(album: AlbumEntity, item: AlbumItem): Promise<boolean> {
    if (album.telegramTopicId && item.telegramTopicId === album.telegramTopicId) return true;
    return this.db.getRepository(UploadSession).existsBy({ albumId: album.id, fileId: item.fileId });
  }
  private async itemIsShared(item: AlbumItem, ignoreSameAlbum = false): Promise<boolean> {
    const otherItem = await this.db.getRepository(AlbumItem).createQueryBuilder("other")
      .where("other.id != :itemId AND (:ignoreSameAlbum = false OR other.albumId != :albumId) AND (other.fileId = :fileId OR (other.telegramChatId = :chatId AND other.telegramMessageId = :messageId))",
        { itemId: item.id, ignoreSameAlbum, albumId: item.albumId, fileId: item.fileId, chatId: item.telegramChatId ?? "", messageId: item.telegramMessageId ?? -1 }).getCount();
    if (otherItem) return true;
    const otherCover = await this.db.getRepository(AlbumEntity).createQueryBuilder("album")
      .where("album.id != :albumId AND album.coverFileId = :fileId", { albumId: item.albumId, fileId: item.fileId }).getCount();
    return Boolean(otherCover || await this.db.getRepository(AlbumModel).existsBy([{ avatarFileId: item.fileId }, { coverFileId: item.fileId }]) ||
      await this.db.getRepository(AlbumCategory).existsBy({ coverFileId: item.fileId }) ||
      await this.fileUsedOutsideAlbums(item.fileId));
  }
  private async softRemoveItemFiles(item: AlbumItem): Promise<void> {
    const candidates = [item.fileId, item.thumbnailFileId, item.variant320FileId, item.variant720FileId, item.variant1280FileId]
      .filter((id): id is string => Boolean(id));
    for (const id of new Set(candidates)) {
      const referenced = await this.db.getRepository(AlbumItem).createQueryBuilder("other")
        .where("other.fileId = :id OR other.thumbnailFileId = :id OR other.variant320FileId = :id OR other.variant720FileId = :id OR other.variant1280FileId = :id", { id }).getCount();
      if (referenced || await this.db.getRepository(AlbumEntity).existsBy({ coverFileId: id }) ||
        await this.db.getRepository(AlbumModel).existsBy([{ avatarFileId: id }, { coverFileId: id }]) ||
        await this.db.getRepository(AlbumCategory).existsBy({ coverFileId: id }) ||
        await this.fileUsedOutsideAlbums(id)) continue;
      if (id !== item.fileId) await this.telegramSync.deleteGeneratedFileMessage(id);
      await this.db.getRepository(FileEntity).softDelete(id);
    }
  }
  private async fileUsedOutsideAlbums(id: string): Promise<boolean> {
    const rows = await this.db.query(`SELECT
      EXISTS(SELECT 1 FROM users WHERE avatar_file_id=$1) OR
      EXISTS(SELECT 1 FROM media WHERE poster_file_id=$1 OR backdrop_file_id=$1 OR file_id=$1 OR trailer_file_id=$1) OR
      EXISTS(SELECT 1 FROM people WHERE photo_file_id=$1) OR
      EXISTS(SELECT 1 FROM media_images WHERE file_id=$1) OR
      EXISTS(SELECT 1 FROM episodes WHERE file_id=$1) OR
      EXISTS(SELECT 1 FROM subtitles WHERE file_id=$1) OR
      EXISTS(SELECT 1 FROM files WHERE deleted_at IS NULL AND id<>$1 AND (thumbnail_file_id=$1 OR poster_file_id=$1)) AS used`, [id]) as Array<{ used: boolean }>;
    return rows[0]?.used ?? false;
  }
  private async requireAlbum(id: string) {
    const album = await this.db.getRepository(AlbumEntity).findOneBy({ id });
    if (!album) throw new NotFoundException("Album not found");
    return album;
  }
  private async requireItem(id: string, itemId: string) {
    const item = await this.db.getRepository(AlbumItem).findOneBy({ id: itemId, albumId: id });
    if (!item) throw new NotFoundException("Album item not found");
    return item;
  }
  private async requireImage(id?: string | null) {
    if (!id) return;
    const file = await this.db.getRepository(FileEntity).findOneBy({ id });
    if (!file || file.status !== FileStatus.Ready || !file.mime.startsWith("image/")) throw new BadRequestException("Choose a ready image file");
  }
  private async validateMetadata(dto: SaveAlbumDto) {
    if (!dto.title.en.trim()) throw new BadRequestException("English title is required");
    if (!await this.db.getRepository(AlbumModel).existsBy({ id: dto.modelId })) throw new BadRequestException("Model not found");
    if (dto.categoryIds.length) {
      const categories = await this.db.getRepository(AlbumCategory).countBy({ id: In(dto.categoryIds) });
      if (categories !== dto.categoryIds.length) throw new BadRequestException("Unknown category");
    }
    if (dto.status === "scheduled" && (!dto.publishAt || Date.parse(dto.publishAt) <= Date.now())) throw new BadRequestException("Choose a future publish time");
  }
}
