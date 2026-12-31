import assert from "node:assert/strict";
import { test } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { UserLocale } from "@streamvault/shared";
import { albumCursor, albumText, itemCursor, parseAlbumCursor, parseItemCursor } from "../src/albums/albums.public.service";
import { assertFullAlbumItemOrder } from "../src/albums/albums.admin.service";
import { AlbumsAdminController } from "../src/albums/albums.admin.controller";
import { AlbumsPublicController, ModelsPublicController } from "../src/albums/albums.public.controller";
import { JwtAuthGuard } from "../src/auth/jwt-auth.guard";
import { PERMISSIONS_KEY } from "../src/auth/require-permissions.decorator";

const id = "00000000-0000-4000-8000-000000000001";

test("album and item cursors preserve stable pagination positions", () => {
  const published = { at: "2026-01-02T03:04:05.000Z", id };
  const item = { order: 4, id };
  assert.deepEqual(parseAlbumCursor(albumCursor(published)), published);
  assert.deepEqual(parseItemCursor(itemCursor(item)), item);
  assert.throws(() => parseAlbumCursor("invalid"), BadRequestException);
  assert.throws(() => parseItemCursor("invalid"), BadRequestException);
});

test("album text falls back to English, then Khmer", () => {
  assert.equal(albumText({ km: "", en: "Golden Hour" }, UserLocale.Khmer), "Golden Hour");
  assert.equal(albumText({ km: "ម៉ោងមាស", en: "" }, UserLocale.English), "ម៉ោងមាស");
});

test("album administration requires its permission and reordering rejects missing or duplicate IDs", () => {
  assert.deepEqual(Reflect.getMetadata(PERMISSIONS_KEY, AlbumsAdminController), ["albums.manage"]);
  const second = "00000000-0000-4000-8000-000000000002";
  assert.doesNotThrow(() => assertFullAlbumItemOrder([id, second], [second, id]));
  assert.throws(() => assertFullAlbumItemOrder([id, second], [id]), BadRequestException);
  assert.throws(() => assertFullAlbumItemOrder([id, second], [id, id]), BadRequestException);
});

test("full album and model media require sign-in", () => {
  assert.deepEqual(Reflect.getMetadata(GUARDS_METADATA, AlbumsPublicController.prototype.items), [JwtAuthGuard]);
  assert.deepEqual(Reflect.getMetadata(GUARDS_METADATA, ModelsPublicController.prototype.items), [JwtAuthGuard]);
});
