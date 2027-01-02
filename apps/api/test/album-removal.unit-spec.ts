import assert from "node:assert/strict";
import { test } from "node:test";
import { DataSource } from "typeorm";
import { AlbumCategory, AlbumEntity, AlbumItem, AlbumModel } from "../src/albums/album.entities";
import { AlbumsAdminService } from "../src/albums/albums.admin.service";
import { AlbumImageVariantsQueue } from "../src/albums/album-image-variants.queue";
import { TelegramSyncQueue } from "../src/albums/telegram-sync.queue";
import { TelegramSyncService } from "../src/albums/telegram-sync.service";
import { AuditService } from "../src/audit/audit.service";
import { FileEntity } from "../src/files/file.entity";
import { UploadSession } from "../src/files/upload-session.entity";
import { SettingsService } from "../src/settings/settings.service";

test("removing an album-owned device upload deletes its Telegram message and library records", async () => {
  const album = { id: "album", modelId: "model", coverFileId: "file", telegramTopicId: 22,
    telegramSyncEnabled: false } as AlbumEntity;
  const item = { id: "item", albumId: "album", fileId: "file", kind: "image", thumbnailFileId: "thumb",
    variant320FileId: "variant", variant720FileId: null, variant1280FileId: null,
    telegramChatId: "123", telegramMessageId: 24, telegramTopicId: 22 } as AlbumItem;
  const model = { id: "model", telegramChatId: "123" } as AlbumModel;
  const removedFiles: string[] = [];
  const deletedMessages: number[] = [];
  let itemDeleted = false;
  const itemRepo = { findOneBy: async () => item, update: async () => undefined,
    softDelete: async () => { itemDeleted = true; },
    createQueryBuilder: () => ({ where() { return this; }, getCount: async () => 0 }) };
  const db = { getRepository: (entity: unknown) => {
    if (entity === AlbumItem) return itemRepo;
    if (entity === AlbumEntity) return { findOneBy: async () => album, update: async () => undefined,
      existsBy: async () => false,
      createQueryBuilder: () => ({ where() { return this; }, getCount: async () => 0 }) };
    if (entity === AlbumModel) return { findOneByOrFail: async () => model, existsBy: async () => false };
    if (entity === AlbumCategory) return { existsBy: async () => false };
    if (entity === UploadSession) return { existsBy: async () => true };
    if (entity === FileEntity) return { softDelete: async (id: string) => { removedFiles.push(id); } };
    throw new Error("Unexpected repository");
  }, query: async () => [{ used: false }] } as unknown as DataSource;
  const sync = { deleteItemMessage: async (_album: AlbumEntity, value: AlbumItem) => {
    deletedMessages.push(value.telegramMessageId!);
  }, deleteGeneratedFileMessage: async () => undefined } as unknown as TelegramSyncService;
  const settings = { publicConfig: async () => ({ groups: { telegramSync: { enabled: false } } }) } as unknown as SettingsService;
  const audit = { record: async () => undefined } as unknown as AuditService;
  const queue = { enqueue: async () => ({ jobId: "sync" }) } as unknown as TelegramSyncQueue;
  const service = new AlbumsAdminService(db, {} as AlbumImageVariantsQueue, queue,
    settings, audit, sync);
  const result = await service.removeItem("album", "item", "owner");
  assert.deepEqual(result, { id: "item", undo: false });
  assert.deepEqual(deletedMessages, [24]);
  assert.deepEqual(removedFiles.sort(), ["file", "thumb", "variant"].sort());
  assert.equal(itemDeleted, true);
});
