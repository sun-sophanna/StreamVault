import assert from "node:assert/strict";
import { test } from "node:test";
import { MediaImageKind } from "@streamvault/shared";
import { selectTimelineAlbum } from "../src/media/timeline-album";

const title = { id: "title", trailerFileId: "trailer", trailerUrl: null, backdropFileId: "backdrop", posterFileId: "poster" };
const item = (id: string, kind: MediaImageKind, sortOrder: number) => ({ id, fileId: id, kind, sortOrder });

test("timeline album uses trailer, clips, screenshots, then sparse image fallbacks", () => {
  const sources = selectTimelineAlbum(title, [item("shot", MediaImageKind.Screenshot, 0), item("clip", MediaImageKind.Video, 1)]);
  assert.deepEqual(sources.map((source) => source.fileId), ["trailer", "clip", "shot", "backdrop", "poster"]);
  assert.deepEqual(sources.map((source) => source.source), ["trailer", "gallery", "gallery", "backdrop", "poster"]);
  assert.deepEqual(selectTimelineAlbum({ ...title, trailerFileId: null, backdropFileId: null }, []).map((source) => source.fileId), ["poster"]);
  assert.deepEqual(selectTimelineAlbum({ ...title, trailerFileId: null, posterFileId: null }, []).map((source) => source.fileId), ["backdrop"]);
  assert.deepEqual(selectTimelineAlbum({ ...title, trailerFileId: null, backdropFileId: null, posterFileId: null }, []), []);
  assert.deepEqual(selectTimelineAlbum(title, [item("a", MediaImageKind.Screenshot, 0), item("b", MediaImageKind.Screenshot, 1), item("c", MediaImageKind.Screenshot, 2)]).map((source) => source.fileId), ["trailer", "a", "b", "c"]);
});

test("main video leads the album without replacing trailer and gallery clips", () => {
  const sources = selectTimelineAlbum({ ...title, mainVideoFileId: "movie-file" }, [item("clip", MediaImageKind.Video, 0)]);
  assert.deepEqual(sources.map((source) => source.source), ["main", "trailer", "gallery", "backdrop", "poster"]);
  assert.equal(sources[0]?.fileId, "movie-file");
});
