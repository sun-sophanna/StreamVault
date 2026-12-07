import assert from "node:assert/strict";
import { test } from "node:test";
import { parseByteRange } from "../src/streaming/range";

test("Range parser accepts bounded, open-ended, and suffix ranges", () => {
  assert.deepEqual(parseByteRange(undefined, 11), {
    start: 0,
    end: 10,
    partial: false,
  });
  assert.deepEqual(parseByteRange("bytes=2-6", 11), {
    start: 2,
    end: 6,
    partial: true,
  });
  assert.deepEqual(parseByteRange("bytes=6-", 11), {
    start: 6,
    end: 10,
    partial: true,
  });
  assert.deepEqual(parseByteRange("bytes=-4", 11), {
    start: 7,
    end: 10,
    partial: true,
  });
  assert.deepEqual(parseByteRange("bytes=0-100", 11), {
    start: 0,
    end: 10,
    partial: true,
  });
});

test("Range parser rejects malformed and unsatisfiable ranges", () => {
  for (const header of [
    "bytes=",
    "bytes=11-",
    "bytes=6-2",
    "bytes=-0",
    "bytes=0-1,3-4",
    "items=0-1",
    "bytes=abc-def",
  ])
    assert.equal(parseByteRange(header, 11), null);
  assert.equal(parseByteRange(undefined, 0), null);
});
