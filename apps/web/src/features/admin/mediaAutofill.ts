import type { FilePrefill, FileSuggestion } from "../files/api/filesApi";

export type AutofillField = "titleEn" | "originalTitle" | "slug" | "year" | "releaseDate" |
  "runtimeMinutes" | "audioLanguages" | "subtitleLanguages" | "publishAt";

export function slugFromTitle(title: string): string {
  return title.normalize("NFKD").replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-+|-+$/gu, "");
}

export function videoAutofill(
  fields: FilePrefill["fields"],
  manual: ReadonlySet<AutofillField>,
): Partial<Record<AutofillField, { value: string; suggestion: FileSuggestion<string | number | string[]> }>> {
  const mapping: Array<[AutofillField, keyof FilePrefill["fields"]]> = [
    ["titleEn", "title"], ["originalTitle", "originalTitle"], ["slug", "slug"],
    ["year", "year"], ["releaseDate", "releaseDate"],
    ["runtimeMinutes", "runtimeMinutes"], ["audioLanguages", "audioLanguages"],
    ["subtitleLanguages", "subtitleLanguages"], ["publishAt", "publishAt"],
  ];
  const result: Partial<Record<AutofillField, { value: string; suggestion: FileSuggestion<string | number | string[]> }>> = {};
  for (const [formField, suggestionField] of mapping) {
    const suggestion = fields[suggestionField];
    if (!suggestion || manual.has(formField)) continue;
    const value = suggestion.value;
    result[formField] = {
      value: Array.isArray(value) ? value.join(", ") : formField === "publishAt"
        ? new Date(String(value)).toISOString().slice(0, 16) : String(value),
      suggestion,
    };
  }
  return result;
}

export function parseVideoEpisode(name: string): { title: string; season: number; episode: number } | null {
  const match = name.match(/(?:^|[\s._-])S(\d{1,2})E(\d{1,3})(?=$|[\s._-])/iu) ??
    name.match(/(?:^|[\s._-])(\d{1,2})x(\d{1,3})(?=$|[\s._-])/iu) ??
    name.match(/(?:^|[\s._-])Ep(?:isode)?[ ._-]*(\d{1,3})(?=$|[\s._-])/iu);
  if (!match) return null;
  const title = name.slice(0, match.index).replace(/^\s*(?:\[[^\]]+\]\s*)+/u, "")
    .replace(/(?:^|[\s._([-])(?:19|20)\d{2}.*$/u, "")
    .replace(/[._]+/gu, " ").replace(/\s+/gu, " ").trim();
  return { title, season: match[2] ? Number(match[1]) : 1, episode: Number(match[2] ?? match[1]) };
}
