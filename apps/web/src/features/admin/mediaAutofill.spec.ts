import assert from "node:assert/strict";
import { test } from "node:test";
import { parseVideoEpisode, videoAutofill } from "./mediaAutofill";

test("video suggestions preserve manually edited fields", () => {
  const fields = {
    title: { value: "From video", source: "fileName" as const, confidence: 0.8 },
    year: { value: 2025, source: "fileName" as const, confidence: 0.7 },
  };
  const result = videoAutofill(fields, new Set(["titleEn"] as const));
  assert.equal(result.titleEn, undefined);
  assert.equal(result.year?.value, "2025");
});

test("episode names keep a shared series title", () => {
  assert.deepEqual(parseVideoEpisode("[GRP] Midnight.Harbor.2025.S01E02.1080p.mkv"), {
    title: "Midnight Harbor", season: 1, episode: 2,
  });
});
