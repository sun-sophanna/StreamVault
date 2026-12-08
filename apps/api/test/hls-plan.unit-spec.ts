import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hlsMasterPlaylist,
  planHlsRenditions,
  signHlsPlaylist,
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

test("HLS playlist links carry the token and reject unexpected paths", () => {
  const token = "signed.token+value";
  assert.match(
    signHlsPlaylist("#EXTM3U\n480p/index.m3u8\n", token, "master"),
    /480p\/index\.m3u8\?token=signed\.token%2Bvalue/,
  );
  assert.match(
    signHlsPlaylist("#EXTM3U\nsegment_00000.ts\n", token, "variant"),
    /segment_00000\.ts\?token=signed\.token%2Bvalue/,
  );
  assert.throws(() => signHlsPlaylist("../private.txt", token, "variant"));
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
