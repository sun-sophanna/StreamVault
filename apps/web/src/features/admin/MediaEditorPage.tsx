import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AgeRating,
  MediaStatus,
  MediaType,
  UserLocale,
} from "@streamvault/shared";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { z } from "zod";
import { FilePicker } from "./FilePicker";
import { SeasonManager } from "./SeasonManager";
import { SubtitleManager } from "./SubtitleManager";
import {
  WizardGallery,
  WizardPeople,
  WizardPreview,
  WizardTags,
} from "./WizardRichSections";
import {
  useAdminGenres,
  useAdminMediaDetail,
  useCreateMedia,
  useDeleteMediaTranslation,
  usePublishMedia,
  useSetMediaGenres,
  useSetMediaTranslation,
  useUpdateMedia,
} from "./api/hooks";
import type { MediaInput } from "./api/mediaApi";
import { mediaField, mediaPanel, mediaPill, mediaPrimary } from "./mediaStyles";
import { PageHeader } from "../../components/admin/PageHeader";
import { StatusBadge } from "../../components/admin/StatusBadge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { DatePicker, DateTimePicker } from "../../components/ui/date-picker";
import { Textarea } from "../../components/ui/textarea";
import { Checkbox } from "../../components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "../../components/ui/tabs";

const formSchema = (messages: {
  required: string;
  slug: string;
  year: string;
  rating: string;
}) =>
  z.object({
    type: z.enum(MediaType),
    slug: z
      .string()
      .trim()
      .min(1, messages.required)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, messages.slug),
    year: z
      .string()
      .refine(
        (value) =>
          !value ||
          (/^\d{4}$/.test(value) &&
            Number(value) >= 1888 &&
            Number(value) <= 2200),
        messages.year,
      ),
    rating: z
      .string()
      .refine(
        (value) =>
          !value ||
          (/^\d+(\.\d)?$/.test(value) &&
            Number(value) >= 0 &&
            Number(value) <= 10),
        messages.rating,
      ),
    posterFileId: z.string(),
    backdropFileId: z.string(),
    fileId: z.string(),
    titleKm: z.string(),
    descriptionKm: z.string(),
    titleEn: z.string(),
    descriptionEn: z.string(),
    genreIds: z.array(z.string()),
    originalTitle: z.string(),
    releaseDate: z.string(),
    runtimeMinutes: z.string(),
    ageRating: z.string(),
    mediaStatus: z.enum(MediaStatus),
    publishAt: z.string(),
    country: z.string(),
    originalLanguage: z.string(),
    audioLanguages: z.string(),
    subtitleLanguages: z.string(),
    studio: z.string(),
  });
type FormValues = z.infer<ReturnType<typeof formSchema>>;
const EMPTY_CREDITS: NonNullable<import("./api/mediaApi").Media["people"]> = [];
const defaults = (fileId = ""): FormValues => ({
  type: MediaType.Movie,
  slug: "",
  year: "",
  rating: "",
  posterFileId: "",
  backdropFileId: "",
  fileId,
  titleKm: "",
  descriptionKm: "",
  titleEn: "",
  descriptionEn: "",
  genreIds: [],
  originalTitle: "",
  releaseDate: "",
  runtimeMinutes: "",
  ageRating: "",
  mediaStatus: MediaStatus.Draft,
  publishAt: "",
  country: "",
  originalLanguage: "",
  audioLanguages: "",
  subtitleLanguages: "",
  studio: "",
});

export function MediaEditorPage() {
  const { id: routeId } = useParams();
  const id = routeId === "new" ? null : (routeId ?? null);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation("admin");
  const [tab, setTab] = useState<UserLocale>(
    i18n.language.startsWith("en") ? UserLocale.English : UserLocale.Khmer,
  );
  const [step, setStep] = useState(0);
  const [genreSearch, setGenreSearch] = useState("");
  const steps = [
    "basics",
    "classification",
    "images",
    "people",
    "video",
    "publish",
  ] as const;
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [publishValidation, setPublishValidation] = useState<
    "english" | "file" | "episodes" | "episodeEnglish" | null
  >(null);
  const initialized = useRef<string | null>(null);
  const detail = useAdminMediaDetail(id);
  const genres = useAdminGenres();
  const create = useCreateMedia();
  const update = useUpdateMedia();
  const setTranslation = useSetMediaTranslation();
  const deleteTranslation = useDeleteMediaTranslation();
  const setGenres = useSetMediaGenres();
  const publish = usePublishMedia();
  const schema = useMemo(
    () =>
      formSchema({
        required: t("media.validation.required"),
        slug: t("media.validation.slug"),
        year: t("media.validation.year"),
        rating: t("media.validation.rating"),
      }),
    [t],
  );
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    control,
    reset,
    trigger,
    formState: { errors, isSubmitted },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: defaults(searchParams.get("fileId") ?? ""),
  });
  useEffect(() => {
    if (detail.data && initialized.current !== detail.data.id) {
      const item = detail.data;
      reset({
        type: item.type,
        slug: item.slug,
        year: item.year === null ? "" : String(item.year),
        rating: item.rating ?? "",
        posterFileId: item.posterFileId ?? "",
        backdropFileId: item.backdropFileId ?? "",
        fileId: item.fileId ?? "",
        titleKm:
          item.translations.find((row) => row.locale === UserLocale.Khmer)
            ?.title ?? "",
        descriptionKm:
          item.translations.find((row) => row.locale === UserLocale.Khmer)
            ?.description ?? "",
        titleEn:
          item.translations.find((row) => row.locale === UserLocale.English)
            ?.title ?? "",
        descriptionEn:
          item.translations.find((row) => row.locale === UserLocale.English)
            ?.description ?? "",
        genreIds: item.genres.map((genre) => genre.id),
        originalTitle: item.originalTitle ?? "",
        releaseDate: item.releaseDate ?? "",
        runtimeMinutes: item.runtimeMinutes ? String(item.runtimeMinutes) : "",
        ageRating: item.ageRating ?? "",
        mediaStatus: item.status ?? MediaStatus.Draft,
        publishAt: item.publishAt ? format(new Date(item.publishAt), "yyyy-MM-dd'T'HH:mm") : "",
        country: item.country ?? "",
        originalLanguage: item.originalLanguage ?? "",
        audioLanguages: item.audioLanguages?.join(", ") ?? "",
        subtitleLanguages: item.subtitleLanguages?.join(", ") ?? "",
        studio: item.studio ?? "",
      });
      initialized.current = item.id;
    }
  }, [detail.data, reset]);
  useEffect(() => {
    if (isSubmitted) void trigger();
  }, [i18n.language, isSubmitted, trigger]);
  const values = watch();
  useEffect(() => {
    if (id || !values.slug) return;
    const timer = window.setTimeout(
      () =>
        localStorage.setItem("streamvault:media-draft", JSON.stringify(values)),
      500,
    );
    return () => window.clearTimeout(timer);
  }, [id, values]);
  useEffect(() => {
    if (id || searchParams.has("fileId")) return;
    try {
      const saved = localStorage.getItem("streamvault:media-draft");
      if (saved) reset({ ...defaults(), ...(JSON.parse(saved) as FormValues) });
    } catch {
      /* ignore invalid local draft */
    }
  }, [id, reset, searchParams]);
  const persist = async (form: FormValues): Promise<string> => {
    setStatus("saving");
    try {
      const payload: MediaInput = {
        type: form.type,
        slug: form.slug.trim(),
        year: form.year ? Number(form.year) : null,
        rating: form.rating ? Number(form.rating) : null,
        posterFileId: form.posterFileId || null,
        backdropFileId: form.backdropFileId || null,
        fileId: form.type === MediaType.Movie ? form.fileId || null : null,
        originalTitle: form.originalTitle || null,
        releaseDate: form.releaseDate || null,
        runtimeMinutes: form.runtimeMinutes
          ? Number(form.runtimeMinutes)
          : null,
        ageRating: form.ageRating ? (form.ageRating as AgeRating) : null,
        status: form.mediaStatus,
        publishAt: form.publishAt
          ? new Date(form.publishAt).toISOString()
          : null,
        country: form.country || null,
        originalLanguage: form.originalLanguage || null,
        audioLanguages: form.audioLanguages
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
        subtitleLanguages: form.subtitleLanguages
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
        studio: form.studio || null,
      };
      const {
        status: requestedStatus,
        publishAt: requestedAt,
        ...metadata
      } = payload;
      const mediaId = id
        ? (await update.mutateAsync({ id, value: metadata })).id
        : (await create.mutateAsync({ ...metadata, status: MediaStatus.Draft }))
            .id;
      for (const [locale, title, description] of [
        [UserLocale.English, form.titleEn, form.descriptionEn],
        [UserLocale.Khmer, form.titleKm, form.descriptionKm],
      ] as const) {
        if (title.trim())
          await setTranslation.mutateAsync({
            mediaId,
            locale,
            title: title.trim(),
            description: description.trim(),
          });
        else if (detail.data?.translations.some((row) => row.locale === locale))
          await deleteTranslation.mutateAsync({ mediaId, locale });
      }
      await setGenres.mutateAsync({ mediaId, genreIds: form.genreIds });
      if (requestedStatus && requestedStatus !== MediaStatus.Draft)
        await update.mutateAsync({
          id: mediaId,
          value: { status: requestedStatus, publishAt: requestedAt },
        });
      setStatus("saved");
      localStorage.removeItem("streamvault:media-draft");
      if (!id) navigate(`/admin/media/${mediaId}`, { replace: true });
      return mediaId;
    } catch (error) {
      setStatus("error");
      throw error;
    }
  };
  const persistRef = useRef(persist);
  persistRef.current = persist;
  useEffect(() => {
    if (!id || detail.data?.isPublished) return;
    let timer: number | undefined;
    const subscription = watch((form) => {
      window.clearTimeout(timer);
      const parsed = schema.safeParse(form);
      if (!parsed.success || parsed.data.mediaStatus !== MediaStatus.Draft)
        return;
      timer = window.setTimeout(
        () => void persistRef.current(parsed.data).catch(() => undefined),
        1800,
      );
    });
    return () => {
      window.clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, [id, detail.data?.isPublished, schema, watch]);
  const save = handleSubmit(async (form) => {
    try {
      await persist({
        ...form,
        mediaStatus: detail.data?.isPublished
          ? form.mediaStatus
          : MediaStatus.Draft,
      });
    } catch {
      /* visible status */
    }
  });
  const schedule = handleSubmit(async (form) => {
    if (!form.publishAt) {
      setStatus("error");
      return;
    }
    try {
      await persist({ ...form, mediaStatus: MediaStatus.Scheduled });
    } catch {
      setStatus("error");
    }
  });
  const togglePublish = handleSubmit(async (form) => {
    setPublishValidation(null);
    if (!detail.data?.isPublished) {
      if (!form.titleEn.trim()) {
        setPublishValidation("english");
        setTab(UserLocale.English);
        return;
      }
      if (form.type === MediaType.Movie && !form.fileId) {
        setPublishValidation("file");
        return;
      }
      if (form.type === MediaType.Series) {
        const episodes =
          detail.data?.seasons?.flatMap((season) => season.episodes ?? []) ??
          [];
        if (!episodes.length) {
          setPublishValidation("episodes");
          return;
        }
        if (
          episodes.some(
            (episode) =>
              !episode.translations?.some(
                (row) => row.locale === UserLocale.English,
              ),
          )
        ) {
          setPublishValidation("episodeEnglish");
          return;
        }
      }
    }
    try {
      const mediaId = await persist(form);
      await publish.mutateAsync({
        id: mediaId,
        isPublished: !detail.data?.isPublished,
      });
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  });
  const fieldError = (message?: string) =>
    message ? (
      <p role="alert" className="mt-1 text-xs text-destructive">
        {message}
      </p>
    ) : null;
  if (id && detail.isPending)
    return (
      <main className="py-8 text-muted-foreground">
        {t("media.loading")}
      </main>
    );
  if (id && detail.isError)
    return (
      <main className="py-8 text-destructive">
        {t("media.loadError")}
      </main>
    );
  return (
    <main className="space-y-6">
      <Link to="/admin/media" className="text-sm text-primary hover:underline">
        {t("media.backToList")}
      </Link>
      <PageHeader
        title={id ? t("media.editTitle") : t("media.createTitle")}
        description={t("media.editorHelp")}
        actions={
          id && (
            <StatusBadge
              status={detail.data?.isPublished ? "success" : "pending"}
            />
          )
        }
      />
      <Tabs
        value={String(step)}
        onValueChange={(value) => setStep(Number(value))}
      >
        <TabsList
          aria-label={t("wizard.stepsLabel")}
          className="flex h-auto max-w-full justify-start overflow-x-auto"
        >
          {steps.map((name, index) => (
            <TabsTrigger key={name} value={String(index)} className="shrink-0">
              {index + 1}. {t(`wizard.steps.${name}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <form
        onSubmit={(event) => void save(event)}
        className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]"
      >
        <div className="space-y-6">
          <section
            hidden={step !== 0}
            className={`${mediaPanel} space-y-5 p-5 sm:p-6`}
          >
            <h2 className="text-xl font-semibold">{t("media.details")}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm text-foreground">
                {t("media.type")}
                <Controller
                  name="type"
                  control={control}
                  render={({ field }) => (
                    <Select<MediaType>
                      value={field.value}
                      onValueChange={(value) => field.onChange(value)}
                    >
                      <SelectTrigger className="mt-1 w-full" aria-label={t("media.type")}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={MediaType.Movie}>
                          {t("media.movie")}
                        </SelectItem>
                        <SelectItem value={MediaType.Series}>
                          {t("media.series")}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </label>
              <label className="text-sm text-foreground">
                {t("media.slug")}
                <Input {...register("slug")} className={`${mediaField} mt-1`} />
                {fieldError(errors.slug?.message)}
              </label>
              <label className="text-sm text-foreground">
                {t("media.year")}
                <Input
                  {...register("year")}
                  inputMode="numeric"
                  className={`${mediaField} mt-1`}
                />
                {fieldError(errors.year?.message)}
              </label>
              <label className="text-sm text-foreground">
                {t("media.rating")}
                <Input
                  {...register("rating")}
                  inputMode="decimal"
                  className={`${mediaField} mt-1`}
                />
                {fieldError(errors.rating?.message)}
              </label>
              <label className="text-sm text-foreground">
                {t("wizard.originalTitle")}
                <Input
                  {...register("originalTitle")}
                  className={`${mediaField} mt-1`}
                />
              </label>
              <div className="text-sm text-foreground">
                {t("wizard.releaseDate")}
                <Controller control={control} name="releaseDate" render={({ field }) => (
                  <DatePicker value={field.value} onChange={field.onChange} label={t("wizard.releaseDate")} className={`${mediaField} mt-1`} />
                )} />
              </div>
              <label className="text-sm text-foreground">
                {t("wizard.runtime")}
                <Input
                  type="number"
                  min="1"
                  {...register("runtimeMinutes")}
                  className={`${mediaField} mt-1`}
                />
              </label>
              <label className="text-sm text-foreground">
                {t("wizard.ageRating")}
                <Controller
                  name="ageRating"
                  control={control}
                  render={({ field }) => (
                    <Select<string>
                      value={field.value || "none"}
                      onValueChange={(value) =>
                        field.onChange(value === "none" ? "" : value)
                      }
                    >
                      <SelectTrigger className="mt-1 w-full" aria-label={t("wizard.ageRating")}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t("wizard.none")}</SelectItem>
                        {Object.values(AgeRating).map((rating) => (
                          <SelectItem key={rating} value={rating}>
                            {rating}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </label>
              <label className="text-sm text-foreground">
                {t("wizard.status")}
                <Controller
                  name="mediaStatus"
                  control={control}
                  render={({ field }) => (
                    <Select<MediaStatus>
                      value={field.value}
                      onValueChange={(value) => field.onChange(value)}
                    >
                      <SelectTrigger className="mt-1 w-full" aria-label={t("wizard.status")}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.values(MediaStatus).map((state) => (
                          <SelectItem key={state} value={state}>
                            {t(`wizard.statuses.${state}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </label>
              <div className="text-sm text-foreground">
                {t("wizard.scheduleAt")}
                <Controller control={control} name="publishAt" render={({ field }) => (
                  <DateTimePicker value={field.value} onChange={field.onChange} label={t("wizard.scheduleAt")} className="mt-1" />
                )} />
              </div>
            </div>
          </section>
          {step === 1 && (
            <section className={`${mediaPanel} space-y-4 p-5 sm:p-6`}>
              <h2 className="text-xl font-semibold">
                {t("wizard.steps.classification")}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  {t("wizard.country")}
                  <Input
                    {...register("country")}
                    maxLength={2}
                    className={`${mediaField} mt-1`}
                  />
                </label>
                <label>
                  {t("wizard.originalLanguage")}
                  <Input
                    {...register("originalLanguage")}
                    className={`${mediaField} mt-1`}
                  />
                </label>
                <label>
                  {t("wizard.audioLanguages")}
                  <Input
                    {...register("audioLanguages")}
                    className={`${mediaField} mt-1`}
                    placeholder={t("wizard.languagesHint")}
                  />
                </label>
                <label>
                  {t("wizard.subtitleLanguages")}
                  <Input
                    {...register("subtitleLanguages")}
                    className={`${mediaField} mt-1`}
                    placeholder={t("wizard.languagesHint")}
                  />
                </label>
                <label>
                  {t("wizard.studio")}
                  <Input
                    {...register("studio")}
                    className={`${mediaField} mt-1`}
                  />
                </label>
              </div>
            </section>
          )}
          {step === 1 && (
            <WizardTags
              id={id}
              selectedIds={detail.data?.tags?.map((tag) => tag.id) ?? []}
            />
          )}
          <section hidden={step !== 0} className={`${mediaPanel} p-5 sm:p-6`}>
            <h2 className="text-xl font-semibold">{t("media.translations")}</h2>
            <Tabs
              value={tab}
              onValueChange={(value) => setTab(value as UserLocale)}
              className="mt-5"
            >
              <TabsList aria-label={t("media.languageTabs")}>
                <TabsTrigger value={UserLocale.Khmer}>
                  {t("media.khmer")}
                </TabsTrigger>
                <TabsTrigger value={UserLocale.English}>
                  {t("media.english")}
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="mt-5 space-y-4">
              {tab === UserLocale.Khmer ? (
                <>
                  <label className="block text-sm text-foreground">
                    {t("media.titleField")}
                    <Input
                      {...register("titleKm")}
                      className={`${mediaField} mt-1`}
                    />
                  </label>
                  <label className="block text-sm text-foreground">
                    {t("media.descriptionField")}
                    <Textarea
                      {...register("descriptionKm")}
                      rows={5}
                      className={`${mediaField} mt-1`}
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="block text-sm text-foreground">
                    {t("media.titleField")}
                    <Input
                      {...register("titleEn")}
                      className={`${mediaField} mt-1`}
                    />
                  </label>
                  <label className="block text-sm text-foreground">
                    {t("media.descriptionField")}
                    <Textarea
                      {...register("descriptionEn")}
                      rows={5}
                      className={`${mediaField} mt-1`}
                    />
                  </label>
                </>
              )}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {t("media.englishRequired")}
            </p>
          </section>
          {step === 2 && (
            <WizardGallery
              id={id}
              onCover={(fileId) =>
                setValue("posterFileId", fileId, { shouldDirty: true })
              }
            />
          )}
          {step === 3 && (
            <WizardPeople
              id={id}
              initial={detail.data?.people ?? EMPTY_CREDITS}
            />
          )}
          {step === 5 && (
            <WizardPreview
              media={detail.data}
              title={values.titleKm || values.titleEn}
              description={values.descriptionKm || values.descriptionEn}
              posterFileId={values.posterFileId}
              backdropFileId={values.backdropFileId}
              missing={[
                !values.titleEn.trim() ? t("media.validation.english") : "",
                values.type === MediaType.Movie && !values.fileId
                  ? t("media.validation.file")
                  : "",
                !values.posterFileId ? t("wizard.missingPoster") : "",
              ].filter(Boolean)}
            />
          )}
          <section
            hidden={step !== 2 && step !== 4}
            className={`${mediaPanel} space-y-5 p-5 sm:p-6`}
          >
            <h2 className="text-xl font-semibold">{t("media.assets")}</h2>
            <div hidden={step !== 2} className="grid gap-5 md:grid-cols-2">
              <FilePicker
                label={t("media.poster")}
                kind="image"
                value={values.posterFileId || null}
                onChange={(fileId) =>
                  setValue("posterFileId", fileId ?? "", { shouldDirty: true })
                }
              />
              <FilePicker
                label={t("media.backdrop")}
                kind="image"
                value={values.backdropFileId || null}
                onChange={(fileId) =>
                  setValue("backdropFileId", fileId ?? "", {
                    shouldDirty: true,
                  })
                }
              />
            </div>
            {step === 4 && values.type === MediaType.Movie && (
              <FilePicker
                label={t("media.movieFile")}
                kind="video"
                value={values.fileId || null}
                onChange={(fileId) =>
                  setValue("fileId", fileId ?? "", { shouldDirty: true })
                }
              />
            )}
          </section>
        </div>
        <aside className="space-y-6">
          <section
            hidden={step !== 1}
            className={`${mediaPanel} space-y-4 p-5 sm:p-6`}
          >
            <h2 className="text-lg font-semibold">{t("media.genresTitle")}</h2>
            <Input
              className={mediaField}
              value={genreSearch}
              onChange={(event) => setGenreSearch(event.target.value)}
              placeholder={t("wizard.searchGenres")}
              aria-label={t("wizard.searchGenres")}
            />
            {genres.isPending ? (
              <p className="text-muted-foreground">{t("media.loading")}</p>
            ) : genres.isError ? (
              <p className="text-destructive">{t("media.loadError")}</p>
            ) : genres.data.length === 0 ? (
              <p className="text-muted-foreground">{t("media.noGenres")}</p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {genres.data
                  .filter(
                    (genre) =>
                      !genreSearch ||
                      genre.slug
                        .toLowerCase()
                        .includes(genreSearch.toLowerCase()) ||
                      genre.translations?.some((row) =>
                        row.name
                          .toLowerCase()
                          .includes(genreSearch.toLowerCase()),
                      ),
                  )
                  .map((genre) => (
                    <label
                      key={genre.id}
                      className="flex items-center gap-3 rounded-xl p-2 hover:bg-accent"
                    >
                      <Checkbox
                        checked={values.genreIds.includes(genre.id)}
                        onCheckedChange={(checked) =>
                          setValue(
                            "genreIds",
                            checked === true
                              ? [...values.genreIds, genre.id]
                              : values.genreIds.filter(
                                  (value) => value !== genre.id,
                                ),
                            { shouldDirty: true },
                          )
                        }
                      />
                      <span
                        className={genre.parentId ? "ml-5" : "font-semibold"}
                      >
                        {genre.translations?.find(
                          (row) =>
                            row.locale ===
                            (i18n.language.startsWith("en")
                              ? UserLocale.English
                              : UserLocale.Khmer),
                        )?.name ??
                          genre.translations?.find(
                            (row) => row.locale === UserLocale.English,
                          )?.name ??
                          genre.slug}
                      </span>
                    </label>
                  ))}
              </div>
            )}
            <Link
              to="/admin/media"
              className="text-sm text-primary hover:underline"
            >
              {t("media.manageGenres")}
            </Link>
          </section>
          <section className={`${mediaPanel} space-y-3 p-5 sm:p-6`}>
            <Button
              type="submit"
              className={`${mediaPrimary} w-full`}
              disabled={status === "saving"}
            >
              {status === "saving"
                ? t("media.saving")
                : detail.data?.isPublished
                  ? t("media.saveChanges")
                  : t("media.saveDraft")}
            </Button>
            {id && (
              <Button
                type="button"
                className={`${mediaPill} w-full`}
                onClick={() => void togglePublish()}
                disabled={status === "saving" || publish.isPending}
              >
                {detail.data?.isPublished
                  ? t("media.unpublish")
                  : t("media.publish")}
              </Button>
            )}
            {step === 5 && (
              <Button
                type="button"
                className={`${mediaPill} w-full`}
                onClick={() => void schedule()}
                disabled={status === "saving"}
              >
                {t("wizard.schedule")}
              </Button>
            )}
            {status === "saved" && (
              <p role="status" className="text-sm text-emerald-300">
                {t("media.saved")}
              </p>
            )}
            {status === "error" && (
              <p role="alert" className="text-sm text-destructive">
                {t("media.saveError")}
              </p>
            )}
            {publishValidation && (
              <p role="alert" className="text-sm text-destructive">
                {t(`media.validation.${publishValidation}`)}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {t("media.publishHelp")}
            </p>
          </section>
          <div className="flex gap-2">
            <Button
              type="button"
              className={mediaPill}
              disabled={step === 0}
              onClick={() => setStep((value) => value - 1)}
            >
              {t("wizard.previous")}
            </Button>
            <Button
              type="button"
              className={mediaPill}
              disabled={step === steps.length - 1}
              onClick={() => setStep((value) => value + 1)}
            >
              {t("wizard.next")}
            </Button>
          </div>
        </aside>
      </form>
      {step === 4 && id && detail.data?.type === MediaType.Series && (
        <div className="mt-6">
          <SeasonManager
            mediaId={id}
            isPublished={detail.data?.isPublished ?? false}
          />
        </div>
      )}
      {step === 4 && id && (
        <div className="mt-6">
          <SubtitleManager
            mediaId={id}
            type={detail.data?.type ?? values.type}
            seasons={detail.data?.seasons ?? []}
          />
        </div>
      )}
    </main>
  );
}
