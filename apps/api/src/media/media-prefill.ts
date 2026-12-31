import { randomBytes } from "node:crypto";
import { QualityBadge } from "@streamvault/shared";
import type { FileEntity, FileVideoMetadata } from "../files/file.entity";

export type SuggestionSource = "fileName" | "videoMetadata" | "telegram" | "server";
export interface Suggestion<T> { value: T; source: SuggestionSource; confidence: number }
export type PrefillFields = Partial<Record<"originalTitle" | "title" | "slug" | "year" | "releaseDate" | "runtimeMinutes" |
  "publishAt" | "qualityBadge" | "audioLanguages" | "subtitleLanguages" | "posterFileId", Suggestion<string | number | string[]>>>;

export function yearFromName(name: string): number | null {
  const match = name.match(/(?:^|[\s._([-])((?:19|20)\d{2})(?=$|[\s._)\]-])/u);
  return match ? Number(match[1]) : null;
}

export function cleanVideoName(name: string): string {
  let title = name.replace(/\.[^.]+$/u, "").replace(/^\s*(?:\[[^\]]+\]\s*)+/u, "");
  title = title.replace(/[-._ ]+[A-Z][A-Z0-9]{1,12}$/u, "");
  const year = title.match(/(?:^|[\s._([-])(?:19|20)\d{2}(?=$|[\s._)\]-])/u);
  if (year?.index !== undefined) title = title.slice(0, year.index);
  title = title.replace(/\[[^\]]+\]|\([^)]*\)/gu, " ")
    .replace(/\b(?:480p|720p|1080p|2160p|4k|web[.-]?dl|webrip|blu[.-]?ray|brrip|hdrip|hdr|x264|x265|hevc|aac|ddp5[.]1|eng(?:lish)?|khm(?:er)?|thai|jpn|japanese|multi)\b/giu, " ")
    .replace(/\b(?:s\d{1,2}e\d{1,3}|\d{1,2}x\d{1,3}|ep(?:isode)?[ ._-]*\d{1,3})\b/giu, " ")
    .replace(/[._]+/gu, " ").replace(/\s+-\s+/gu, " ").replace(/\s+/gu, " ").trim();
  return title;
}

export function parseEpisodeName(name: string): { title: string; season: number; episode: number } | null {
  const match = name.match(/(?:^|[\s._-])S(\d{1,2})E(\d{1,3})(?=$|[\s._-])/iu) ??
    name.match(/(?:^|[\s._-])(\d{1,2})x(\d{1,3})(?=$|[\s._-])/iu) ??
    name.match(/(?:^|[\s._-])Ep(?:isode)?[ ._-]*(\d{1,3})(?=$|[\s._-])/iu);
  if (!match) return null;
  return { title: cleanVideoName(name), season: match[2] ? Number(match[1]) : 1, episode: Number(match[2] ?? match[1]) };
}

export function asciiSlug(title: string): string {
  return title.normalize("NFKD").replace(/[\u0300-\u036f]/gu, "").toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-+|-+$/gu, "");
}

export async function uniqueMediaSlug(title: string, fallback: string, year: number | null,
  exists: (slug: string) => Promise<boolean>): Promise<string> {
  const base = asciiSlug(title) || asciiSlug(cleanVideoName(fallback)) || `title-${randomBytes(3).toString("hex")}`;
  if (!(await exists(base))) return base;
  const dated = year ? `${base}-${year}` : base;
  if (dated !== base && !(await exists(dated))) return dated;
  let suffix = 2;
  while (await exists(`${dated}-${suffix}`)) suffix++;
  return `${dated}-${suffix}`;
}

export function qualityFromHeight(height: number | undefined | null): QualityBadge | null {
  if (!height) return null;
  return height >= 2160 ? QualityBadge.UHD : height >= 1080 ? QualityBadge.FHD : height >= 720 ? QualityBadge.HD : QualityBadge.SD;
}

export function prefillFromFile(file: FileEntity, now: Date): PrefillFields {
  const metadata: FileVideoMetadata = file.metadata ?? {};
  const tags = metadata.formatTags ?? {};
  const titleTag = tags.title?.trim();
  const dateTag = tags.date ?? "";
  const cleaned = cleanVideoName(file.name);
  const caption = file.caption?.split(/\r?\n/u)[0]?.trim() ?? "";
  const poorName = /^video[-_ ]?\d+$/iu.test(cleaned) || cleaned.length < 2;
  const title = titleTag || (!poorName ? cleaned : caption || cleaned);
  const titleSource: SuggestionSource = titleTag ? "videoMetadata" : poorName && caption ? "telegram" : "fileName";
  const fields: PrefillFields = {
    originalTitle: { value: title, source: titleSource, confidence: titleTag ? 0.98 : poorName ? 0.65 : 0.82 },
    title: { value: title, source: titleSource, confidence: titleTag ? 0.98 : poorName ? 0.65 : 0.82 },
    publishAt: { value: now.toISOString(), source: "server", confidence: 1 },
  };
  const nameYear = yearFromName(file.name);
  const tagYear = /^(?:19|20)\d{2}$/u.test(tags.year ?? "") ? Number(tags.year) :
    /^(?:19|20)\d{2}(?:-\d{2}-\d{2})?$/u.test(dateTag) ? Number(dateTag.slice(0, 4)) : null;
  const year = nameYear ?? tagYear;
  if (year) fields.year = { value: year, source: nameYear ? "fileName" : "videoMetadata", confidence: nameYear ? 0.7 : 0.9 };
  if (/^(?:19|20)\d{2}-\d{2}-\d{2}$/u.test(dateTag))
    fields.releaseDate = { value: dateTag, source: "videoMetadata", confidence: 0.9 };
  const duration = metadata.durationSec ?? file.durationSec;
  if (duration && duration > 0) fields.runtimeMinutes = { value: Math.round(duration / 60), source: metadata.source === "telegram" ? "telegram" : "videoMetadata", confidence: 0.95 };
  const quality = qualityFromHeight(metadata.height ?? file.height);
  if (quality) fields.qualityBadge = { value: quality, source: metadata.source === "telegram" ? "telegram" : "videoMetadata", confidence: 0.98 };
  if (metadata.audioLanguages?.length) fields.audioLanguages = { value: metadata.audioLanguages, source: "videoMetadata", confidence: 0.95 };
  if (metadata.subtitleLanguages?.length) fields.subtitleLanguages = { value: metadata.subtitleLanguages, source: "videoMetadata", confidence: 0.95 };
  if (file.thumbnailFileId) fields.posterFileId = { value: file.thumbnailFileId, source: "videoMetadata", confidence: 0.55 };
  return fields;
}
