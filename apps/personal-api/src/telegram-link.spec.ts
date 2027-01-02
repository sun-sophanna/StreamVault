import assert from "node:assert/strict";
import { test } from "node:test";
import { firstTelegramLocation, nativeTelegramLink } from "./telegram-link";

test("native Telegram fallback links use private channel message coordinates", () => {
  assert.equal(nativeTelegramLink("-100123456", 42), "https://t.me/c/123456/42");
  assert.equal(nativeTelegramLink("123456", 42), "https://t.me/c/123456/42");
  assert.equal(nativeTelegramLink("invalid", 42), null);
  assert.equal(nativeTelegramLink("123456", 0), null);
});

test("album items fall back to a complete file location without mixing coordinates", () => {
  const location = firstTelegramLocation(
    { chatId: "123", messageId: null },
    { chatId: "456", messageId: 42, accessHash: "789" },
    { chatId: "999", messageId: 24 },
  );
  assert.deepEqual(location, { chatId: "456", messageId: 42, accessHash: "789" });
  assert.equal(firstTelegramLocation({ chatId: null, messageId: 42 }), null);
});
