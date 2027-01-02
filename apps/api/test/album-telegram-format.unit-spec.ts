import assert from "node:assert/strict";
import { test } from "node:test";
import { telegramAbout, telegramCaption, telegramName } from "../src/albums/telegram-sync-format";

test("Telegram names combine both languages and respect the 128 character limit", () => {
  assert.equal(telegramName({ en: "Golden Hour", km: "ម៉ោងមាស" }), "Golden Hour - ម៉ោងមាស");
  assert.equal(telegramName({ en: "Golden Hour", km: "" }), "Golden Hour");
  assert.ok(telegramName({ en: "Long title ".repeat(20), km: "" }).length <= 128);
});

test("Telegram descriptions and captions stop at clean word boundaries", () => {
  const about = telegramAbout({ en: "A long description ".repeat(30), km: "" }, "both");
  assert.ok(about.length <= 255);
  assert.ok(!about.endsWith("descript"));
  const caption = telegramCaption([{ label: "Title", value: { en: "Golden Hour", km: "ម៉ោងមាស" } }], "both", 80);
  assert.match(caption, /Title \(EN\)/);
  assert.match(caption, /Title \(KM\)/);
  assert.ok(caption.length <= 80);
});
