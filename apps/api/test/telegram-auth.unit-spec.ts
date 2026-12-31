import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { test } from "node:test";
import { validateTelegramAuth } from "../src/auth/telegram-auth";

const token = "123456:bot-test-token";
const now = Date.UTC(2026, 0, 1, 12);

function sign(fields: Record<string, string>, kind: "mini" | "widget") {
  const check = Object.entries(fields).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => `${key}=${value}`).join("\n");
  const secret = kind === "mini" ? createHmac("sha256", "WebAppData").update(token).digest() : createHash("sha256").update(token).digest();
  return new URLSearchParams({ ...fields, hash: createHmac("sha256", secret).update(check).digest("hex") }).toString();
}

test("accepts signed Mini App init data", () => {
  const data = sign({ auth_date: String(now / 1000), user: JSON.stringify({ id: 123, first_name: "Sok", language_code: "km" }) }, "mini");
  assert.deepEqual(validateTelegramAuth(data, token, "mini", now), { id: "123", displayName: "Sok", languageCode: "km" });
});

test("rejects tampered and expired Mini App init data", () => {
  const data = sign({ auth_date: String(now / 1000), user: JSON.stringify({ id: 123, first_name: "Sok" }) }, "mini");
  assert.throws(() => validateTelegramAuth(data.replace("Sok", "Sam"), token, "mini", now));
  assert.throws(() => validateTelegramAuth(data, token, "mini", now + 3_601_000));
});

test("accepts Telegram browser widget data with its distinct secret", () => {
  const data = sign({ auth_date: String(now / 1000), id: "456", first_name: "Dara" }, "widget");
  assert.equal(validateTelegramAuth(data, token, "widget", now).id, "456");
  assert.throws(() => validateTelegramAuth(data, token, "mini", now));
});
