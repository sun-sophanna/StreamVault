import assert from "node:assert/strict";
import { test } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { UserLocale } from "@streamvault/shared";
import { albumCursor, albumText, itemCursor, parseAlbumCursor, parseItemCursor } from "../src/albums/albums.public.service";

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
