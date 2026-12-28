import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { FileStatus } from "@streamvault/shared";
import { DataSource, In } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { UploadSession } from "../files/upload-session.entity";
import { AlbumCategory, AlbumCategoryMap, AlbumEntity, AlbumItem, AlbumModel } from "./album.entities";
import { AddAlbumItemsDto, AdminAlbumListDto, AlbumCaptionDto, ReorderAlbumItemsDto, SaveAlbumCategoryDto, SaveAlbumDto, SaveAlbumModelDto } from "./albums.admin.dto";
import { AlbumImageVariantsQueue } from "./album-image-variants.queue";

export function assertFullAlbumItemOrder(activeIds: string[], requestedIds: string[]): void {
  if (activeIds.length !== requestedIds.length || new Set(requestedIds).size !== requestedIds.length || requestedIds.some((id) => !activeIds.includes(id)))
    throw new BadRequestException("The full active item order is required");
}

@Injectable()
export class AlbumsAdminService {
  constructor(@Inject(DataSource) private readonly db: DataSource,
    @Inject(AlbumImageVariantsQueue) private readonly variants: AlbumImageVariantsQueue) {}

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

  async createModel(dto: SaveAlbumModelDto) {
    await this.requireImage(dto.avatarFileId);
    await this.requireImage(dto.coverFileId);
    return this.db.getRepository(AlbumModel).save(this.db.getRepository(AlbumModel).create({ ...dto, avatarFileId: dto.avatarFileId ?? null, coverFileId: dto.coverFileId ?? null }));
  }
  async updateModel(id: string, dto: SaveAlbumModelDto) {
    const model = await this.db.getRepository(AlbumModel).findOneBy({ id });
    if (!model) throw new NotFoundException("Model not found");
    await this.requireImage(dto.avatarFileId);
    await this.requireImage(dto.coverFileId);
    return this.db.getRepository(AlbumModel).save({ ...model, ...dto, avatarFileId: dto.avatarFileId ?? null, coverFileId: dto.coverFileId ?? null });
  }
  async deleteModel(id: string) {
    if (await this.db.getRepository(AlbumEntity).existsBy({ modelId: id })) throw new ConflictException("Model has albums");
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
    if (await this.db.getRepository(AlbumCategoryMap).existsBy({ categoryId: id })) throw new ConflictException("Category has albums");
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
    return { ...album, model, categoryIds: categories.map((row) => row.categoryId), items, uploads: uploads.map((session) => ({ id: session.id, name: session.name, status: session.status, receivedBytes: Number(session.receivedBytes), size: Number(session.size), fileId: session.fileId, duplicateFileId: session.duplicateFileId, createdAt: session.createdAt })) };
  }
  async create(dto: SaveAlbumDto) {
    await this.validateMetadata(dto);
    if (dto.status === "published" || dto.status === "scheduled") throw new BadRequestException("Add an item before publishing");
    return this.db.transaction(async (manager) => {
      const album = await manager.getRepository(AlbumEntity).save(manager.getRepository(AlbumEntity).create({
        ...dto, albumDate: dto.albumDate ?? null, publishAt: dto.publishAt ? new Date(dto.publishAt) : null,
        publishedAt: dto.status === "published" ? new Date() : null, coverFileId: null,
      }));
      if (dto.categoryIds.length) await manager.getRepository(AlbumCategoryMap).save(dto.categoryIds.map((categoryId) => ({ albumId: album.id, categoryId })));
      return album;
    });
  }
  async update(id: string, dto: SaveAlbumDto) {
    await this.validateMetadata(dto);
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(AlbumEntity);
      const album = await repo.findOne({ where: { id }, lock: { mode: "pessimistic_write" } });
      if (!album) throw new NotFoundException("Album not found");
      if ((dto.status === "published" || dto.status === "scheduled") && !await manager.getRepository(AlbumItem).existsBy({ albumId: id })) throw new BadRequestException("Add an item before publishing");
      const updated = await repo.save({ ...album, ...dto, albumDate: dto.albumDate ?? null,
        publishAt: dto.publishAt ? new Date(dto.publishAt) : null,
        publishedAt: dto.status === "published" ? album.publishedAt ?? new Date() : album.publishedAt });
      await manager.getRepository(AlbumCategoryMap).delete({ albumId: id });
      if (dto.categoryIds.length) await manager.getRepository(AlbumCategoryMap).save(dto.categoryIds.map((categoryId) => ({ albumId: id, categoryId })));
      return updated;
    });
  }
  async delete(id: string) {
    const result = await this.db.getRepository(AlbumEntity).softDelete(id);
    if (!result.affected) throw new NotFoundException("Album not found");
  }

  async addItems(id: string, dto: AddAlbumItemsDto) {
    await this.requireAlbum(id);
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
          thumbnailFileId: file.thumbnailFileId, variant320FileId: null, variant720FileId: null, blurhash: file.metadata?.blurhash ?? null }));
        created.push(item);
      }
      const album = await manager.getRepository(AlbumEntity).findOneBy({ id });
      const cover = created.find((item) => item.kind === "image");
      if (album && !album.coverFileId && cover) await manager.getRepository(AlbumEntity).update(id, { coverFileId: cover.fileId });
      return { items: created, duplicates };
    });
    for (const item of result.items) if (item.kind === "image") await this.variants.enqueue(item.id);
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
    return { coverFileId: item.fileId };
  }
  async removeItem(id: string, itemId: string) {
    const item = await this.requireItem(id, itemId);
    await this.db.getRepository(AlbumItem).softDelete(itemId);
    const album = await this.requireAlbum(id);
    if (album.coverFileId === item.fileId) await this.db.getRepository(AlbumEntity).update(id, { coverFileId: null });
    return { id: itemId, undo: true };
  }
  async undoItem(id: string, itemId: string) {
    const repo = this.db.getRepository(AlbumItem);
    const item = await repo.createQueryBuilder("item").withDeleted().where("item.id=:itemId AND item.albumId=:id", { itemId, id }).getOne();
    if (!item) throw new NotFoundException("Album item not found");
    if (await repo.existsBy({ albumId: id, fileId: item.fileId })) throw new ConflictException("File is already in this album");
    await repo.restore(itemId);
    return repo.findOneBy({ id: itemId });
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
