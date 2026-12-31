import assert from "node:assert/strict";
import { test } from "node:test";
import { albumLayout } from "./timelineLayout";

test("album layout selects each collage and overflow count", () => {
  assert.deepEqual(albumLayout(1), { kind: "single", visible: 1, hidden: 0 });
  assert.deepEqual(albumLayout(2), { kind: "pair", visible: 2, hidden: 0 });
  assert.deepEqual(albumLayout(3), { kind: "triple", visible: 3, hidden: 0 });
  assert.deepEqual(albumLayout(4), { kind: "quad", visible: 4, hidden: 0 });
  assert.deepEqual(albumLayout(5), { kind: "mosaic", visible: 5, hidden: 0 });
  assert.deepEqual(albumLayout(8), { kind: "mosaic", visible: 5, hidden: 3 });
});
