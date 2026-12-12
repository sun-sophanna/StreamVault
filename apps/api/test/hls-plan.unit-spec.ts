import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hlsMasterPlaylist,
  hlsMasterPath,
  planHlsRenditions,
  validateHlsPlaylist,
} from "../src/jobs/hls-plan";

test("HLS rendition planner uses only heights at or below the source", () => {
  assert.deepEqual(planHlsRenditions(640, 360), []);
  assert.deepEqual(
    planHlsRenditions(1280, 720).map((item) => item.height),
    [480, 720],
  );
  assert.deepEqual(
    planHlsRenditions(1920, 1080).map((item) => item.height),
    [480, 720, 1080],
  );
  assert.deepEqual(
    planHlsRenditions(3840, 2160).map((item) => item.height),
    [480, 720, 1080],
  );
});

test("HLS token path preserves relative variants and segments", () => {
  const token = "signed.token+value";
  const fileId = "0353dd9b-adf3-4cb4-8943-0794fc0d76bf";
  const master = new URL(hlsMasterPath(token, fileId), "https://example.test");
  const variant = new URL("480p/index.m3u8", master);
  const segment = new URL("segment_00000.ts", variant);
  assert.equal(variant.pathname, `/hls/signed.token%2Bvalue/${fileId}/480p/index.m3u8`);
  assert.equal(segment.pathname, `/hls/signed.token%2Bvalue/${fileId}/480p/segment_00000.ts`);
  assert.equal(validateHlsPlaylist("#EXTM3U\n480p/index.m3u8\n", "master"), "#EXTM3U\n480p/index.m3u8\n");
  assert.equal(validateHlsPlaylist("#EXTM3U\nsegment_00000.ts\n", "variant"), "#EXTM3U\nsegment_00000.ts\n");
  assert.throws(() => validateHlsPlaylist("../private.txt", "variant"));
});

test("HLS rendition planner preserves aspect ratio with even dimensions", () => {
  const renditions = planHlsRenditions(1920, 1080);
  assert.deepEqual(
    renditions.map((item) => item.width),
    [854, 1280, 1920],
  );
  assert.ok(renditions.every((item) => item.width % 2 === 0));
  assert.deepEqual(planHlsRenditions(0, 1080), []);
  const master = hlsMasterPlaylist(renditions);
  assert.match(
    master,
    /#EXT-X-STREAM-INF:BANDWIDTH=1496000,RESOLUTION=854x480\n480p\/index.m3u8/,
  );
  assert.match(master, /1080p\/index.m3u8/);
});
