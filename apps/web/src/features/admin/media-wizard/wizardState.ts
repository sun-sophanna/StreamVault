import { AgeRating, MediaStatus, MediaType } from "@streamvault/shared";
import { z } from "zod";

export const wizardSteps = ["video", "details", "classification", "images", "people", "review"] as const;
export type WizardStep = (typeof wizardSteps)[number];
export const wizardSchema = z.object({
  type: z.enum(MediaType), fileId: z.string(), titleEn: z.string(), titleKm: z.string(),
  descriptionEn: z.string(), descriptionKm: z.string(), originalTitle: z.string(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u).or(z.literal("")),
  year: z.string().refine((value) => !value || (/^\d{4}$/u.test(value) && Number(value) >= 1888 && Number(value) <= 2200)),
  runtimeMinutes: z.string(), ageRating: z.string(), rating: z.string(),
  releaseDate: z.string(), posterFileId: z.string(), backdropFileId: z.string(),
  genreIds: z.array(z.string()), country: z.string(), originalLanguage: z.string(),
  audioLanguages: z.string(), subtitleLanguages: z.string(), studio: z.string(),
  publishAt: z.string(), mediaStatus: z.enum(MediaStatus),
  qualityBadge: z.string(), tmdbId: z.string(),
});
export type WizardValues = z.infer<typeof wizardSchema>;
export const wizardDefaults = (fileId = ""): WizardValues => ({
  type: MediaType.Movie, fileId, titleEn: "", titleKm: "", descriptionEn: "", descriptionKm: "",
  originalTitle: "", slug: "", year: "", runtimeMinutes: "", ageRating: "", rating: "",
  releaseDate: "", posterFileId: "", backdropFileId: "", genreIds: [], country: "",
  originalLanguage: "", audioLanguages: "", subtitleLanguages: "", studio: "",
  publishAt: "", mediaStatus: MediaStatus.Draft,
  qualityBadge: "", tmdbId: "",
});

export type StepIssue = "video" | "title" | "slug" | "year" | "poster" | "genres";
export const stepSchemas = [
  z.object({ videoCount: z.number().min(1) }),
  z.object({ titleEn: z.string().trim().min(1), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
    year: z.string().refine((value) => !value || (/^\d{4}$/u.test(value) && Number(value) >= 1888 && Number(value) <= 2200)) }),
  z.object({ genreIds: z.array(z.string()).min(1) }),
  z.object({ posterFileId: z.string().min(1) }),
  z.object({}), z.object({}),
] as const;
export const stepFields: Array<Array<keyof WizardValues>> = [
  ["fileId"], ["titleEn", "slug", "year"], ["genreIds"], ["posterFileId"], [], [],
];
export function stepIssues(step: number, values: WizardValues, videoCount: number): StepIssue[] {
  const schema = stepSchemas[step] ?? stepSchemas[5];
  const parsed = schema.safeParse({ ...values, videoCount });
  if (parsed.success) return [];
  const issueName: Record<string, StepIssue> = { videoCount: "video", titleEn: "title", slug: "slug", year: "year", posterFileId: "poster", genreIds: "genres" };
  return parsed.error.issues.flatMap((issue) => {
    const name = issueName[String(issue.path[0])];
    return name ? [name] : [];
  });
}

const storedDraft = z.object({ id: z.string().uuid().nullable(), values: wizardSchema, step: z.number().int().min(0).max(5) });
export function restoreWizardDraft(raw: string | null): { id: string | null; values: WizardValues; step: number } | null {
  if (!raw) return null;
  try { const parsed = storedDraft.safeParse(JSON.parse(raw)); return parsed.success ? parsed.data : null; }
  catch { return null; }
}
export const validAgeRatings = Object.values(AgeRating);
