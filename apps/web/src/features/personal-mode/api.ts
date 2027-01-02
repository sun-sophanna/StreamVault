export const personalApiUrl = (import.meta.env.VITE_PERSONAL_API_URL || "http://127.0.0.1:8787").replace(/\/$/, "");

export interface PersonalSession {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; displayName: string | null };
}

export interface PersonalCategory {
  id: string;
  slug: string;
  name: string;
  count: number;
}

export interface PersonalAlbum {
  id: string;
  slug: string;
  title: string;
  description: string;
  albumDate: string | null;
  rating: string;
  publishedAt: string;
  photoCount: number;
  videoCount: number;
  model: { id: string; slug: string; name: string };
}

export interface PersonalAlbumItem {
  id: string;
  kind: "image" | "video";
  caption: string;
  durationSec: number | null;
  nativeTelegramUrl: string | null;
  telegramChatId?: string | null;
  telegramMessageId?: number | null;
  telegramAccessHash?: string | null;
  thumbnailTelegramChatId?: string | null;
  thumbnailTelegramMessageId?: number | null;
  thumbnailTelegramAccessHash?: string | null;
}

export interface PersonalPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface PersonalHome {
  categories: PersonalCategory[];
  models: { id: string; slug: string; name: string }[];
  albums: PersonalPage<PersonalAlbum>;
}

export class PersonalApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "PersonalApiError";
  }
}

export async function personalRequest<T>(path: string, accessToken?: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (options?.body) headers.set("Content-Type", "application/json");
  const response = await fetch(`${personalApiUrl}${path}`, { ...options, headers, signal: options?.signal ?? AbortSignal.timeout(15_000) });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message = body && typeof body === "object" && "message" in body && typeof body.message === "string"
      ? body.message : `HTTP ${response.status}`;
    throw new PersonalApiError(message, response.status);
  }
  return response.json() as Promise<T>;
}

export function nativeTelegramUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "t.me" ? url.href : null;
  } catch {
    return null;
  }
}
