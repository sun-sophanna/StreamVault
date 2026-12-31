import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { MediaStatus, MediaType, UserLocale, type AgeRating } from "@streamvault/shared";
import { useForm } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { format } from "date-fns";
import { useAdminMediaDetail, useCreateMedia, useDeleteMediaTranslation, usePublishMedia, useSetMediaGenres, useSetMediaTranslation, useUpdateMedia } from "../api/hooks";
import { mediaApi, type MediaInput } from "../api/mediaApi";
import { useFile, useFilePrefill } from "../../files/api/hooks";
import { filesApi, type FileSuggestion, type LibraryFile } from "../../files/api/filesApi";
import { parseVideoEpisode, slugFromTitle, videoAutofill, type AutofillField } from "../mediaAutofill";
import type { SelectedEpisodeVideo } from "../SeriesVideoList";
import { restoreWizardDraft, stepFields, stepIssues, wizardDefaults, wizardSchema, type StepIssue, type WizardValues } from "./wizardState";

const storageKey = "streamvault:media-wizard-draft";
export type SaveStatus = "idle" | "saving" | "saved" | "error";

export function useMediaDraft(routeId: string | null, initialFileId: string | null) {
  const navigate = useNavigate();
  const { t } = useTranslation("admin");
  const [draftId, setDraftId] = useState<string | null>(routeId);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [blocked, setBlocked] = useState<StepIssue[]>([]);
  const [stepErrors, setStepErrors] = useState<number[]>([]);
  const [seriesFiles, setSeriesFiles] = useState<SelectedEpisodeVideo[]>([]);
  const [autofilled, setAutofilled] = useState<Partial<Record<AutofillField, FileSuggestion<string | number | string[]>>>>({});
  const [tmdbImages, setTmdbImages] = useState<{ posterUrl: string | null; backdropUrl: string | null }>({ posterUrl: null, backdropUrl: null });
  const manual = useRef(new Set<AutofillField>());
  const createdHere = useRef(new Set<string>());
  const initializing = useRef<string | null>(null);
  const creating = useRef<Promise<string> | null>(null);
  const saving = useRef<Promise<string | null> | null>(null);
  const revision = useRef(0);
  const createdEpisodes = useRef(new Set<string>());
  const form = useForm<WizardValues>({ resolver: zodResolver(wizardSchema), defaultValues: wizardDefaults(initialFileId ?? "") });
  const values = form.watch();
  const detail = useAdminMediaDetail(draftId);
  const primaryFileId = values.type === MediaType.Movie ? values.fileId : seriesFiles[0]?.id ?? "";
  const primaryFile = useFile(primaryFileId || null);
  const prefill = useFilePrefill(primaryFileId || null);
  const episodeFiles = useQuery({ queryKey: ["wizard-episode-files", seriesFiles.map((file) => file.id)],
    queryFn: () => Promise.all(seriesFiles.map((file) => filesApi.file(file.id))), enabled: seriesFiles.length > 0,
    refetchInterval: (query) => query.state.data?.some((file) => file.status === "processing" || file.status === "uploading") ? 2000 : false });
  const videoCount = values.type === MediaType.Movie ? Number(Boolean(values.fileId)) : seriesFiles.length;
  const videoReady = values.type === MediaType.Movie ? primaryFile.data?.status === "ready" : Boolean(episodeFiles.data?.length && episodeFiles.data.every((file) => file.status === "ready"));
  const create = useCreateMedia();
  const update = useUpdateMedia();
  const translate = useSetMediaTranslation();
  const deleteTranslation = useDeleteMediaTranslation();
  const setGenres = useSetMediaGenres();
  const publishMutation = usePublishMedia();

  useEffect(() => { if (routeId && routeId !== draftId) setDraftId(routeId); }, [routeId, draftId]);
  useEffect(() => {
    if (!detail.data || initializing.current === detail.data.id || createdHere.current.has(detail.data.id)) return;
    const item = detail.data;
    form.reset({ type: item.type, fileId: item.fileId ?? "", slug: item.slug,
      titleEn: item.translations.find((row) => row.locale === UserLocale.English)?.title ?? "",
      titleKm: item.translations.find((row) => row.locale === UserLocale.Khmer)?.title ?? "",
      descriptionEn: item.translations.find((row) => row.locale === UserLocale.English)?.description ?? "",
      descriptionKm: item.translations.find((row) => row.locale === UserLocale.Khmer)?.description ?? "",
      originalTitle: item.originalTitle ?? "", year: item.year == null ? "" : String(item.year),
      runtimeMinutes: item.runtimeMinutes == null ? "" : String(item.runtimeMinutes),
      ageRating: item.ageRating ?? "", rating: item.rating ?? "", releaseDate: item.releaseDate ?? "",
      posterFileId: item.posterFileId ?? "", backdropFileId: item.backdropFileId ?? "",
      genreIds: item.genres.map((genre) => genre.id), country: item.country ?? "",
      originalLanguage: item.originalLanguage ?? "", audioLanguages: item.audioLanguages?.join(", ") ?? "",
      subtitleLanguages: item.subtitleLanguages?.join(", ") ?? "", studio: item.studio ?? "",
      publishAt: item.publishAt ? format(new Date(item.publishAt), "yyyy-MM-dd'T'HH:mm") : "",
      mediaStatus: item.status ?? MediaStatus.Draft,
      qualityBadge: item.qualityBadges?.[0] ?? "", tmdbId: item.tmdbId ?? "" });
    if (item.type === MediaType.Series) setSeriesFiles(item.seasons?.flatMap((season) => season.episodes?.map((episode) => ({
      id: episode.fileId, name: `${t("wizard.autofill.episodeTitle")} ${episode.number}`,
      seriesTitle: item.slug, durationSec: episode.durationSec, season: season.number, episode: episode.number,
    })) ?? []) ?? []);
    for (const season of item.seasons ?? []) for (const episode of season.episodes ?? []) createdEpisodes.current.add(episode.fileId);
    initializing.current = item.id;
  }, [detail.data, form, t]);

  useEffect(() => {
    if (routeId || initialFileId) return;
    const stored = restoreWizardDraft(localStorage.getItem(storageKey));
    if (!stored) return;
    form.reset(stored.values);
    setStep(stored.step);
    if (stored.id) { createdHere.current.add(stored.id); setDraftId(stored.id); navigate(`/admin/media/${stored.id}/edit`, { replace: true }); }
  }, [routeId, initialFileId, form, navigate]);

  useEffect(() => {
    if (!prefill.data || prefill.data.fileId !== primaryFileId) return;
    const changes = videoAutofill(prefill.data.fields, manual.current);
    for (const [name, suggestion] of Object.entries(changes) as Array<[AutofillField, NonNullable<typeof changes[AutofillField]>]>) {
      if (form.getFieldState(name).isDirty) continue;
      form.setValue(name, suggestion.value, { shouldDirty: false });
      setAutofilled((old) => ({ ...old, [name]: suggestion.suggestion }));
    }
    if (prefill.data.fields.qualityBadge && !form.getValues("qualityBadge"))
      form.setValue("qualityBadge", String(prefill.data.fields.qualityBadge.value), { shouldDirty: true });
  }, [prefill.data, primaryFileId, form]);

  useEffect(() => {
    const subscription = form.watch((next, { name }) => {
      if (name === "titleEn" && manual.current.has("titleEn") && !manual.current.has("slug")) {
        const slug = slugFromTitle(next.titleEn ?? "");
        if (slug) form.setValue("slug", slug, { shouldDirty: true });
      }
      if (draftId && name) {
        revision.current += 1;
        setStatus("idle");
        window.clearTimeout(autosaveTimer.current);
        autosaveTimer.current = window.setTimeout(() => void persistRef.current?.(), 1500);
      }
    });
    return () => subscription.unsubscribe();
  }, [form, draftId]);
  const autosaveTimer = useRef<number | undefined>(undefined);
  const persistRef = useRef<(() => Promise<string | null>) | null>(null);

  useEffect(() => {
    if (values.mediaStatus === MediaStatus.Published || values.mediaStatus === MediaStatus.Scheduled) {
      localStorage.removeItem(storageKey);
      return;
    }
    const timer = window.setTimeout(() => localStorage.setItem(storageKey, JSON.stringify({ id: draftId, values, step })), 400);
    return () => window.clearTimeout(timer);
  }, [draftId, values, step]);
  useEffect(() => {
    const warning = (event: BeforeUnloadEvent) => { if (form.formState.isDirty && status !== "saved") { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", warning);
    return () => window.removeEventListener("beforeunload", warning);
  }, [form.formState.isDirty, status]);

  const createDraft = async (type: MediaType, file?: LibraryFile): Promise<string> => {
    if (draftId) return draftId;
    if (creating.current) return creating.current;
    const temporarySlug = `draft-${crypto.randomUUID().slice(0, 8)}`;
    form.setValue("slug", temporarySlug);
    creating.current = create.mutateAsync({ type, slug: temporarySlug, fileId: type === MediaType.Movie && file?.status === "ready" ? file.id : null, status: MediaStatus.Draft })
      .then((result) => { createdHere.current.add(result.id); setDraftId(result.id); navigate(`/admin/media/${result.id}/edit`, { replace: true }); return result.id; })
      .finally(() => { creating.current = null; });
    return creating.current;
  };
  const chooseVideo = async (file: LibraryFile) => {
    if (values.type === MediaType.Movie) form.setValue("fileId", file.id, { shouldDirty: true });
    else {
      const parsed = parseVideoEpisode(file.name);
      setSeriesFiles((old) => old.some((row) => row.id === file.id) ? old : [...old, {
        id: file.id, name: file.name, durationSec: file.durationSec ?? null,
        seriesTitle: parsed?.title || old[0]?.seriesTitle || file.name.replace(/\.[^.]+$/u, ""),
        season: parsed?.season ?? 1, episode: parsed?.episode ?? old.length + 1,
      }].sort((a, b) => a.season - b.season || a.episode - b.episode));
    }
    try { await createDraft(values.type, file); } catch { setStatus("error"); }
  };

  const persist = async (): Promise<string | null> => {
    if (saving.current) return saving.current;
    saving.current = (async () => {
      if (!draftId) return null;
      setStatus("saving");
      try {
        const value = form.getValues();
        const startingRevision = revision.current;
        const payload: Partial<MediaInput> = {
          type: value.type, slug: value.slug, year: value.year ? Number(value.year) : null,
          rating: value.rating ? Number(value.rating) : null,
          fileId: value.type === MediaType.Movie && primaryFile.data?.status === "ready" ? value.fileId : null,
          posterFileId: value.posterFileId || null, backdropFileId: value.backdropFileId || null,
          originalTitle: value.originalTitle || null, releaseDate: value.releaseDate || null,
          runtimeMinutes: value.runtimeMinutes ? Number(value.runtimeMinutes) : null,
          ageRating: value.ageRating ? value.ageRating as AgeRating : null,
          country: value.country || null, originalLanguage: value.originalLanguage || null,
          audioLanguages: value.audioLanguages.split(",").map((part) => part.trim()).filter(Boolean),
          subtitleLanguages: value.subtitleLanguages.split(",").map((part) => part.trim()).filter(Boolean),
          studio: value.studio || null, qualityBadges: value.qualityBadge ? [value.qualityBadge] : [], tmdbId: value.tmdbId || null,
        };
        await update.mutateAsync({ id: draftId, value: payload });
        for (const [locale, title, description] of [
          [UserLocale.English, value.titleEn, value.descriptionEn], [UserLocale.Khmer, value.titleKm, value.descriptionKm],
        ] as const) {
          if (title.trim()) await translate.mutateAsync({ mediaId: draftId, locale, title: title.trim(), description: description.trim() });
          else if (detail.data?.translations.some((row) => row.locale === locale)) await deleteTranslation.mutateAsync({ mediaId: draftId, locale });
        }
        await setGenres.mutateAsync({ mediaId: draftId, genreIds: value.genreIds });
        if (value.type === MediaType.Series && episodeFiles.data) {
          const seasonIds = new Map<number, string>();
          for (const file of seriesFiles) {
            if (createdEpisodes.current.has(file.id) || !episodeFiles.data.some((row) => row.id === file.id && row.status === "ready")) continue;
            const existingSeason = detail.data?.seasons?.find((row) => row.number === file.season);
            let seasonId = seasonIds.get(file.season) ?? existingSeason?.id;
            if (!seasonId) { seasonId = (await mediaApi.createSeason({ mediaId: draftId, number: file.season })).id; seasonIds.set(file.season, seasonId); }
            const episode = await mediaApi.createEpisode({ seasonId, value: { fileId: file.id, number: file.episode, durationSec: file.durationSec } });
            await mediaApi.setEpisodeTranslation({ episodeId: episode.id, locale: UserLocale.English, title: `${t("wizard.autofill.episodeTitle")} ${file.episode}`, description: "" });
            createdEpisodes.current.add(file.id);
          }
        }
        if (revision.current === startingRevision) {
          setStatus("saved"); setSavedAt(new Date()); form.reset(value);
        } else {
          setStatus("idle");
          window.clearTimeout(autosaveTimer.current);
          autosaveTimer.current = window.setTimeout(() => void persistRef.current?.(), 100);
        }
        return draftId;
      } catch { setStatus("error"); return null; }
    })().finally(() => { saving.current = null; });
    return saving.current;
  };
  persistRef.current = persist;
  useEffect(() => { if (videoReady && draftId) void persistRef.current?.(); }, [videoReady, draftId]);

  const goToStep = async (next: number, validate = false): Promise<boolean> => {
    if (next > 0 && videoCount === 0) return false;
    if (validate) {
      await form.trigger(stepFields[step] ?? []);
      const issues = stepIssues(step, form.getValues(), videoCount);
      setBlocked(issues);
      if (issues.length) { setStepErrors((old) => [...new Set([...old, step])]); return false; }
      setStepErrors((old) => old.filter((index) => index !== step));
    }
    if (draftId && form.formState.isDirty) await persist();
    setStep(next); setBlocked([]);
    requestAnimationFrame(() => document.getElementById("wizard-step-heading")?.focus());
    return true;
  };
  const checklist: Array<{ step: number; ok: boolean; key: "details" | "genres" | "poster" | "videoReady" }> = [
    { step: 1, ok: Boolean(values.titleEn.trim() && values.slug), key: "details" },
    { step: 2, ok: values.genreIds.length > 0, key: "genres" },
    { step: 3, ok: Boolean(values.posterFileId), key: "poster" },
    { step: 0, ok: videoCount > 0 && videoReady, key: "videoReady" },
  ];
  const publishNow = async () => {
    if (!checklist.every((item) => item.ok)) { setStepErrors(checklist.filter((item) => !item.ok).map((item) => item.step)); return false; }
    const id = await persist();
    if (!id) return false;
    try { await publishMutation.mutateAsync({ id, isPublished: true }); form.setValue("mediaStatus", MediaStatus.Published); localStorage.removeItem(storageKey); setStatus("saved"); return true; }
    catch { setStatus("error"); return false; }
  };
  const schedule = async () => {
    if (!checklist.every((item) => item.ok) || !values.publishAt || new Date(values.publishAt) <= new Date()) return false;
    const id = await persist(); if (!id) return false;
    try { await update.mutateAsync({ id, value: { status: MediaStatus.Scheduled, publishAt: new Date(values.publishAt).toISOString() } });
      form.setValue("mediaStatus", MediaStatus.Scheduled); localStorage.removeItem(storageKey); setStatus("saved"); return true; }
    catch { setStatus("error"); return false; }
  };
  const unpublish = async () => {
    if (!draftId) return false;
    try { await publishMutation.mutateAsync({ id: draftId, isPublished: false });
      form.setValue("mediaStatus", MediaStatus.Draft); setStatus("saved"); return true; }
    catch { setStatus("error"); return false; }
  };
  const markManual = (field: AutofillField) => { manual.current.add(field); setAutofilled((old) => ({ ...old, [field]: undefined })); };
  const resetFromVideo = (field?: AutofillField) => {
    if (!prefill.data) return;
    const protectedFields = new Set(manual.current);
    if (field) protectedFields.delete(field); else protectedFields.clear();
    for (const [name, suggestion] of Object.entries(videoAutofill(prefill.data.fields, protectedFields)) as Array<[AutofillField, { value: string; suggestion: FileSuggestion<string | number | string[]> }]>) {
      if (field && name !== field) continue;
      manual.current.delete(name); form.setValue(name, suggestion.value, { shouldDirty: true });
      setAutofilled((old) => ({ ...old, [name]: suggestion.suggestion }));
    }
  };
  return { form, values, draftId, detail, step, setStep, blocked, stepErrors, goToStep, status, savedAt,
    saveDraft: persist, publishNow, schedule, unpublish, checklist, videoCount, videoReady, primaryFile, prefill,
    seriesFiles, setSeriesFiles, chooseVideo, qualityBadge: values.qualityBadge || null,
    setQualityBadge: (value: string | null) => form.setValue("qualityBadge", value ?? "", { shouldDirty: true }),
    tmdbId: values.tmdbId || null,
    setTmdbId: (value: string | null) => form.setValue("tmdbId", value ?? "", { shouldDirty: true }),
    tmdbImages, setTmdbImages,
    autofilled, markManual, resetFromVideo };
}
export type MediaDraft = ReturnType<typeof useMediaDraft>;
