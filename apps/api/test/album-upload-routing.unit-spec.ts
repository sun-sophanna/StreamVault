import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { AlbumsAdminController } from "../src/albums/albums.admin.controller";
import { AlbumsAdminService } from "../src/albums/albums.admin.service";
import { AlbumUploadDto } from "../src/albums/albums.admin.dto";
import { TelegramSyncQueue } from "../src/albums/telegram-sync.queue";
import { TelegramSyncService } from "../src/albums/telegram-sync.service";
import { AuthenticatedRequest } from "../src/auth/auth.types";
import { AlbumEntity, AlbumItem, AlbumModel } from "../src/albums/album.entities";
import { UploadService } from "../src/files/upload.service";
import { SettingsService } from "../src/settings/settings.service";

test("album uploads use an existing topic even when global sync is off", async () => {
  const calls: Array<{ destinationChatId?: string; topicId?: number; keepOriginal?: boolean }> = [];
  const albums = { detail: async () => ({ telegramSyncEnabled: false, telegramTopicId: 42,
    model: { telegramChatId: "123" } }) } as unknown as AlbumsAdminService;
  const uploads = { create: async (input: { destinationChatId?: string; topicId?: number; keepOriginal?: boolean }) => {
    calls.push(input); return { id: "upload" };
  } } as unknown as UploadService;
  const settings = { publicConfig: async () => ({ groups: { telegramSync: { enabled: false, sendAs: "document" } } }) } as unknown as SettingsService;
  const controller = new AlbumsAdminController(albums, uploads, {} as TelegramSyncQueue,
    {} as TelegramSyncService, {} as DataSource, settings);
  const dto = { name: "photo.jpg", size: 100, mime: "image/jpeg", destinationChatId: "general" } as AlbumUploadDto;
  const request = { user: { id: "owner" } } as AuthenticatedRequest;

  await controller.createUpload("album", dto, request);
  assert.equal(calls[0]?.destinationChatId, "123");
  assert.equal(calls[0]?.topicId, 42);
  assert.equal(calls[0]?.keepOriginal, true);
});

test("album uploads wait for their topic instead of falling back to General", async () => {
  const albums = { detail: async () => ({ telegramSyncEnabled: true, telegramTopicId: null,
    model: { telegramChatId: "123" } }) } as unknown as AlbumsAdminService;
  const uploads = { create: async () => { throw new Error("Upload should not start"); } } as unknown as UploadService;
  const settings = { publicConfig: async () => ({ groups: { telegramSync: { enabled: true, sendAs: "document" } } }) } as unknown as SettingsService;
  const controller = new AlbumsAdminController(albums, uploads, {} as TelegramSyncQueue,
    {} as TelegramSyncService, {} as DataSource, settings);
  await assert.rejects(() => controller.createUpload("album", { name: "photo.jpg", size: 100, mime: "image/jpeg" } as AlbumUploadDto,
    { user: { id: "owner" } } as AuthenticatedRequest), ConflictException);
});

test("an existing model group also blocks a General upload until its album topic is linked", async () => {
  const albums = { detail: async () => ({ telegramSyncEnabled: false, telegramTopicId: null,
    model: { telegramChatId: "123" } }) } as unknown as AlbumsAdminService;
  const uploads = { create: async () => { throw new Error("Upload should not start"); } } as unknown as UploadService;
  const settings = { publicConfig: async () => ({ groups: { telegramSync: { enabled: false, sendAs: "document" } } }) } as unknown as SettingsService;
  const controller = new AlbumsAdminController(albums, uploads, {} as TelegramSyncQueue,
    {} as TelegramSyncService, {} as DataSource, settings);
  await assert.rejects(() => controller.createUpload("album", { name: "photo.jpg", size: 100, mime: "image/jpeg" } as AlbumUploadDto,
    { user: { id: "owner" } } as AuthenticatedRequest), ConflictException);
});

test("an album can create its topic in an existing model group with global sync off", async () => {
  let forced = false;
  const album = { id: "album", modelId: "model", rating: "general" } as AlbumEntity;
  const db = { getRepository: (entity: unknown) => entity === AlbumEntity
    ? { findOneByOrFail: async () => album, update: async () => undefined }
    : entity === AlbumModel ? { findOneBy: async () => ({ telegramChatId: "123" }) }
      : entity === AlbumItem ? { findBy: async () => [] }
      : { } } as unknown as DataSource;
  const queue = { enqueue: async (_type: string, _id: string, _actor: string, force: boolean) => {
    forced = force; return { jobId: "job" };
  } } as unknown as TelegramSyncQueue;
  const settings = { publicConfig: async () => ({ groups: { telegramSync: { enabled: false, syncMature: false } } }) } as unknown as SettingsService;
  const controller = new AlbumsAdminController({} as AlbumsAdminService, {} as UploadService, queue,
    {} as TelegramSyncService, db, settings);
  await controller.syncAlbum("album", { confirmMature: false }, { user: { id: "owner" } } as AuthenticatedRequest);
  assert.equal(forced, true);
});
