import assert from "node:assert/strict";
import { test } from "node:test";
import { UserLocale } from "@streamvault/shared";
import { resolveLocale } from "../src/media/locale";

test("catalog language chooses explicit query and weighted Accept-Language", () => {
  assert.equal(
    resolveLocale(undefined, "en;q=0.5, km-KH;q=0.9"),
    UserLocale.Khmer,
  );
  assert.equal(
    resolveLocale(undefined, "en; q=0.5, km-KH; q=0.9"),
    UserLocale.Khmer,
  );
  assert.equal(
    resolveLocale(undefined, "km;q=0, en;q=0.7"),
    UserLocale.English,
  );
  assert.equal(resolveLocale(UserLocale.English, "km"), UserLocale.English);
  assert.equal(resolveLocale(undefined, "fr, en;q=0.8"), UserLocale.English);
});
