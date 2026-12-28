import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { FileStatus, UserLocale } from "@streamvault/shared";
import { DataSource, In } from "typeorm";
import { AlbumCategory, AlbumEntity, AlbumModel } from "../src/albums/album.entities";
import { AlbumImageVariantsQueue } from "../src/albums/album-image-variants.queue";
import { AlbumsAdminService } from "../src/albums/albums.admin.service";
import { AlbumsPublicService } from "../src/albums/albums.public.service";
import { databaseOptions } from "../src/database/database-options";
import { FileEntity } from "../src/files/file.entity";
import { SettingsService } from "../src/settings/settings.service";

const url = process.env.ALBUMS_TEST_DATABASE_URL;

test("albums persist, filter unpublished titles, page, reorder and undo", { skip: !url }, async () => {
  const db = new DataSource(databaseOptions(url!));
  await db.initialize();
  const prefix = randomUUID().slice(0, 8);
  const modelIds: string[] = [];
  const categoryIds: string[] = [];
  const albumIds: string[] = [];
  const fileIds: string[] = [];
  try {
    const variants = { enqueue: async () => undefined } as unknown as AlbumImageVariantsQueue;
    const admin = new AlbumsAdminService(db, variants);
    const settings = { publicConfig: async () => ({ groups: { albums: { enabled: true } } }) } as SettingsService;
    const config = { getOrThrow: () => "album-integration-secret" } as unknown as ConfigService;
    const publicAlbums = new AlbumsPublicService(db, settings, new JwtService(), config);
    const model = await admin.createModel({ slug: `model-${prefix}`, name: { en: "Amara", km: "" }, bio: { en: "", km: "" }, status: "published" });
    modelIds.push(model.id);
    const category = await admin.createCategory({ slug: `fashion-${prefix}`, name: { en: "Fashion", km: "" }, status: "published" });
    categoryIds.push(category.id);
    const file = await db.getRepository(FileEntity).save(db.getRepository(FileEntity).create({ name: "image.jpg", size: "120", mime: "image/jpeg", status: FileStatus.Ready, folderId: null, channelId: null, telegramMessageId: null }));
    fileIds.push(file.id);
    const base = { modelId: model.id, description: { en: "", km: "" }, rating: "general" as const, status: "draft" as const, categoryIds: [category.id] };
    const first = await admin.create({ ...base, slug: `golden-hour-${prefix}`, title: { en: "Golden Hour", km: "" } });
    albumIds.push(first.id);
    const added = await admin.addItems(first.id, { fileIds: [file.id] });
    assert.equal(added.items.length, 1);
    assert.deepEqual((await admin.addItems(first.id, { fileIds: [file.id] })).duplicates, [file.id]);
    await admin.update(first.id, { ...base, status: "published", slug: first.slug, title: first.title });
    const second = await admin.create({ ...base, slug: `later-${prefix}`, title: { en: "Later", km: "" } });
    albumIds.push(second.id);
    await admin.addItems(second.id, { fileIds: [file.id] });
    await admin.update(second.id, { ...base, status: "scheduled", publishAt: "2099-01-01T00:00:00.000Z", slug: second.slug, title: second.title });
    const page = await publicAlbums.page({ limit: 1, category: category.slug, lang: UserLocale.Khmer });
    assert.equal(page.items.length, 1);
    assert.equal(page.items[0]?.title, "Golden Hour");
    assert.equal(page.items[0]?.photoCount, 1);
    assert.equal(page.nextCursor, null);
    const itemId = added.items[0]!.id;
    await admin.reorder(first.id, { ids: [itemId] });
    await admin.removeItem(first.id, itemId);
    assert.equal((await publicAlbums.items(first.slug, { limit: 10, lang: UserLocale.English })).items.length, 0);
    await admin.undoItem(first.id, itemId);
    assert.equal((await publicAlbums.items(first.slug, { limit: 10, lang: UserLocale.English })).items.length, 1);
  } finally {
    if (albumIds.length) await db.getRepository(AlbumEntity).delete({ id: In(albumIds) });
    if (categoryIds.length) await db.getRepository(AlbumCategory).delete({ id: In(categoryIds) });
    if (modelIds.length) await db.getRepository(AlbumModel).delete({ id: In(modelIds) });
    if (fileIds.length) await db.getRepository(FileEntity).delete({ id: In(fileIds) });
    await db.destroy();
  }
});
