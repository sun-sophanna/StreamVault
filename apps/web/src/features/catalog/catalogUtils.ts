import { UserLocale } from "@streamvault/shared";
import { apiBaseUrl } from "../../lib/apiBaseUrl";

const apiBase = apiBaseUrl;
export const catalogLanguage = (language: string): UserLocale =>
  language.startsWith("en") ? UserLocale.English : UserLocale.Khmer;
export const imageUrl = (fileId: string, kind: "thumbnail" | "image") =>
  `${apiBase}/files/${encodeURIComponent(fileId)}/${kind}`;
export const avatarUrl = (id: string) => `${apiBase}/avatars/${encodeURIComponent(id)}`;
export const streamUrl = (path: string) => new URL(path, apiBase).toString();
export const progressPercent = (position: number, duration: number | null) =>
  duration && duration > 0
    ? Math.min(100, Math.max(0, (position / duration) * 100))
    : 0;
