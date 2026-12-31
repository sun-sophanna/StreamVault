import assert from "node:assert/strict";
import { test } from "node:test";
import { QualityBadge } from "@streamvault/shared";
import type { FileEntity } from "../src/files/file.entity";
import { mapProbeMetadata } from "../src/jobs/probe-metadata";
import { asciiSlug, cleanVideoName, parseEpisodeName, prefillFromFile, qualityFromHeight, uniqueMediaSlug, yearFromName } from "../src/media/media-prefill";

test("cleaning handles release tags, years, Khmer names, and title tags", () => {
  assert.equal(cleanVideoName("Midnight.Harbor.2025.1080p.WEB-DL.x264-GRP.mkv"), "Midnight Harbor");
  assert.equal(cleanVideoName("[Group] Title (2019) [1080p].mp4"), "Title");
  assert.equal(cleanVideoName("Title_2020.mp4"), "Title");
  assert.equal(cleanVideoName("The Long Road.mkv"), "The Long Road");
  assert.equal(cleanVideoName("ខ្សែភាពយន្ត_2022.mp4"), "ខ្សែភាពយន្ត");
  assert.equal(yearFromName("Title_2020.mp4"), 2020);
  assert.equal(yearFromName("The Long Road.mkv"), null);
  const tagged = prefillFromFile({ name: "Bad.Name.2025.mkv", metadata: { formatTags: { title: "Good Title" } },
    caption: null, durationSec: null, height: null, thumbnailFileId: null } as unknown as FileEntity, new Date("2026-12-21T00:00:00Z"));
  assert.equal(tagged.originalTitle?.value, "Good Title");
  assert.equal(tagged.originalTitle?.source, "videoMetadata");
});

test("slug generation uses year and numeric suffixes without inventing Latin for Khmer", async () => {
  assert.equal(asciiSlug("Midnight Harbor"), "midnight-harbor");
  const taken = new Set(["midnight-harbor", "midnight-harbor-2025", "midnight-harbor-2025-2"]);
  assert.equal(await uniqueMediaSlug("Midnight Harbor", "fallback", 2025, async (slug) => taken.has(slug)), "midnight-harbor-2025-3");
  assert.equal(await uniqueMediaSlug("ខ្សែភាពយន្ត", "Movie File.mkv", null, async () => false), "movie-file");
});

test("probe mapping captures streams and prefill ignores encoding date for release", () => {
  const metadata = mapProbeMetadata({ format: { duration: "7265.5", bit_rate: "4500000", format_name: "matroska",
    tags: { title: "Film", date: "2025", creation_time: "2026-11-01T00:00:00Z", encoding_date: "2026-11-02" } },
    streams: [{ codec_type: "video", codec_name: "h264", width: 1920, height: 1080 },
      { codec_type: "audio", codec_name: "aac", tags: { language: "eng" } },
      { codec_type: "subtitle", tags: { language: "khm" } }] });
  assert.equal(metadata.durationSec, 7266);
  assert.equal(metadata.audioCodec, "aac");
  assert.deepEqual(metadata.audioLanguages, ["eng"]);
  const fields = prefillFromFile({ name: "Film.mkv", metadata, caption: null, durationSec: null,
    height: null, thumbnailFileId: null } as FileEntity, new Date("2026-12-21T00:00:00Z"));
  assert.equal(fields.runtimeMinutes?.value, 121);
  assert.equal(fields.qualityBadge?.value, QualityBadge.FHD);
  assert.equal(fields.releaseDate, undefined);
  assert.equal(fields.year?.value, 2025);
  assert.equal(qualityFromHeight(2160), QualityBadge.UHD);
});

test("episode names support S01E02, 1x02, and Ep 02", () => {
  assert.deepEqual(parseEpisodeName("Harbor.S01E02.1080p.mkv"), { title: "Harbor", season: 1, episode: 2 });
  assert.deepEqual(parseEpisodeName("Harbor.2x03.mkv"), { title: "Harbor", season: 2, episode: 3 });
  assert.deepEqual(parseEpisodeName("Harbor Ep 02.mp4"), { title: "Harbor", season: 1, episode: 2 });
  assert.equal(parseEpisodeName("Harbor.mkv"), null);
});
