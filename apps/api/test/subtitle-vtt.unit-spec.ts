import assert from "node:assert/strict";
import { test } from "node:test";
import { subtitleToVtt } from "../src/streaming/subtitle-vtt";

test("converts UTF-8 Khmer SRT timing and preserves text", () => {
  const input = "\uFEFF1\r\n00:00:01,250 --> 00:00:03,750\r\nសួស្តី ពិភពលោក\r\n";
  assert.equal(subtitleToVtt(input), "WEBVTT\n\n1\n00:00:01.250 --> 00:00:03.750\nសួស្តី ពិភពលោក\n");
});

test("keeps an existing WebVTT file and rejects invalid timing", () => {
  assert.equal(subtitleToVtt("WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHello"),
    "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHello\n");
  assert.throws(() => subtitleToVtt("not subtitles"));
});
