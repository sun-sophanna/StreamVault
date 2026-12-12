import assert from "node:assert/strict";
import { test } from "node:test";
import { shiftWebVtt, toWebVtt } from "./captionText";

test("converts Khmer SRT to WebVTT and shifts cues", () => {
  const vtt = toWebVtt("1\n00:00:01,000 --> 00:00:02,000\nសួស្តី");
  assert.match(vtt, /00:00:01\.000 --> 00:00:02\.000\nសួស្តី/);
  assert.match(shiftWebVtt(vtt, 1.5), /00:00:02\.500 --> 00:00:03\.500/);
});
