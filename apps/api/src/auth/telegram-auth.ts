import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { UnauthorizedException } from "@nestjs/common";

export interface TelegramIdentity {
  id: string;
  displayName: string;
  languageCode?: string;
}

function validatedFields(raw: string, token: string, kind: "mini" | "widget", now: number): URLSearchParams {
  const fields = new URLSearchParams(raw);
  const hash = fields.get("hash");
  const authDate = Number(fields.get("auth_date"));
  if (!hash || !/^[a-f\d]{64}$/i.test(hash) || !Number.isSafeInteger(authDate) ||
    authDate > Math.floor(now / 1000) + 60 || Math.floor(now / 1000) - authDate > 3600)
    throw new UnauthorizedException("Invalid Telegram authentication");
  const entries = [...fields.entries()].filter(([key]) => key !== "hash" && key !== "signature");
  if (entries.length !== new Set(entries.map(([key]) => key)).size)
    throw new UnauthorizedException("Invalid Telegram authentication");
  const check = entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, value]) => `${key}=${value}`).join("\n");
  const secret = kind === "mini"
    ? createHmac("sha256", "WebAppData").update(token).digest()
    : createHash("sha256").update(token).digest();
  const expected = createHmac("sha256", secret).update(check).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, "hex")))
    throw new UnauthorizedException("Invalid Telegram authentication");
  return fields;
}

export function validateTelegramAuth(raw: string, token: string, kind: "mini" | "widget", now = Date.now()): TelegramIdentity {
  const fields = validatedFields(raw, token, kind, now);
  let user: Record<string, unknown>;
  if (kind === "mini") {
    try { user = JSON.parse(fields.get("user") ?? "") as Record<string, unknown>; }
    catch { throw new UnauthorizedException("Invalid Telegram authentication"); }
  } else {
    user = Object.fromEntries(fields.entries());
  }
  const id = user.id;
  if ((typeof id !== "string" && typeof id !== "number") || !/^\d{1,20}$/.test(String(id)))
    throw new UnauthorizedException("Invalid Telegram authentication");
  const name = [user.first_name, user.last_name].filter((part): part is string => typeof part === "string").join(" ").trim();
  return { id: String(id), displayName: name.slice(0, 160) || `Telegram ${id}`, languageCode: typeof user.language_code === "string" ? user.language_code : undefined };
}
