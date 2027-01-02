import type { PersonalBindings, SessionClaims } from "./types";

const encoder = new TextEncoder();

export function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64url(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function sha256(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function accessKeyMatches(key: string, expectedHash: string): Promise<boolean> {
  if (key.length < 32 || !/^[a-f0-9]{64}$/i.test(expectedHash)) return false;
  const actual = await sha256(key);
  let difference = 0;
  for (let index = 0; index < 64; index++) difference |= actual.charCodeAt(index) ^ expectedHash.toLowerCase().charCodeAt(index);
  return difference === 0;
}

async function signingKey(secret: string): Promise<CryptoKey> {
  if (secret.length < 32) throw new Error("Personal Mode token secret must be at least 32 characters");
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signToken(claims: SessionClaims, secret: string): Promise<string> {
  const body = base64url(encoder.encode(JSON.stringify(claims)));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(body)));
  return `${body}.${base64url(signature)}`;
}

export async function verifyToken(token: string, secret: string, type: SessionClaims["typ"]): Promise<SessionClaims | null> {
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra) return null;
  try {
    const valid = await crypto.subtle.verify("HMAC", await signingKey(secret), fromBase64url(signature), encoder.encode(body));
    if (!valid) return null;
    const claims: unknown = JSON.parse(new TextDecoder().decode(fromBase64url(body)));
    if (!claims || typeof claims !== "object") return null;
    const value = claims as Partial<SessionClaims>;
    if (value.typ !== type || typeof value.sub !== "string" || typeof value.sid !== "string" ||
      typeof value.ver !== "number" || typeof value.exp !== "number" || typeof value.nonce !== "string" ||
      value.exp <= Math.floor(Date.now() / 1000)) return null;
    return value as SessionClaims;
  } catch { return null; }
}

export function newClaims(ownerId: string, sessionId: string, version: number, type: SessionClaims["typ"]): SessionClaims {
  return { sub: ownerId, sid: sessionId, ver: version, typ: type, nonce: crypto.randomUUID(),
    exp: Math.floor(Date.now() / 1000) + (type === "access" ? 15 * 60 : 7 * 24 * 60 * 60) };
}

export function validBindings(env: PersonalBindings): boolean {
  return Boolean(env.DATABASE_URL && /^[0-9a-f-]{36}$/i.test(env.PERSONAL_OWNER_USER_ID) &&
    /^[0-9a-f]{64}$/i.test(env.PERSONAL_ACCESS_KEY_SHA256) && env.PERSONAL_TOKEN_SECRET?.length >= 32 && env.ALLOWED_ORIGIN);
}
