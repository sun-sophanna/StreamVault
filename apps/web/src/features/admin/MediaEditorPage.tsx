import { useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { MediaType, UserLocale } from "@streamvault/shared";
import { useForm } from "react-hook-form";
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
  });
type FormValues = z.infer<ReturnType<typeof formSchema>>;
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
      });
      initialized.current = item.id;
    }
  }, [detail.data, reset]);
  useEffect(() => {
    if (isSubmitted) void trigger();
  }, [i18n.language, isSubmitted, trigger]);
  const values = watch();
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
      };
      const mediaId = id
        ? (await update.mutateAsync({ id, value: payload })).id
        : (await create.mutateAsync(payload)).id;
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
      setStatus("saved");
      if (!id) navigate(`/admin/media/${mediaId}`, { replace: true });
      return mediaId;
    } catch (error) {
      setStatus("error");
      throw error;
    }
  };
  const save = handleSubmit(async (form) => {
    try {
      await persist(form);
    } catch {
      /* visible status */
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
      <p role="alert" className="mt-1 text-xs text-red-300">
        {message}
      </p>
    ) : null;
  if (id && detail.isPending)
    return (
      <main className="mx-auto max-w-7xl px-6 py-14 text-zinc-400">
        {t("media.loading")}
      </main>
    );
  if (id && detail.isError)
    return (
      <main className="mx-auto max-w-7xl px-6 py-14 text-red-300">
        {t("media.loadError")}
      </main>
    );
  return (
    <main className="mx-auto max-w-7xl px-6 py-10 sm:px-8 lg:px-12">
      <Link
        to="/admin/media"
        className="text-sm text-[#b5a7ff] hover:underline"
      >
        {t("media.backToList")}
      </Link>
      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[0.24em] text-[#a99aff]">
            {t("eyebrow")}
          </p>
          <h1 className="mt-2 text-4xl font-semibold">
            {id ? t("media.editTitle") : t("media.createTitle")}
          </h1>
          <p className="mt-2 text-zinc-400">{t("media.editorHelp")}</p>
        </div>
        {id && (
          <span
            className={`rounded-full px-4 py-2 text-sm ${detail.data?.isPublished ? "bg-emerald-400/10 text-emerald-300" : "bg-[#6d4aff]/15 text-[#b5a7ff]"}`}
          >
            {detail.data?.isPublished ? t("media.published") : t("media.draft")}
          </span>
        )}
      </div>
      <form
        onSubmit={(event) => void save(event)}
        className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]"
      >
        <div className="space-y-6">
          <section className={`${mediaPanel} space-y-5 p-5 sm:p-6`}>
            <h2 className="text-xl font-semibold">{t("media.details")}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm text-zinc-300">
                {t("media.type")}
                <select {...register("type")} className={`${mediaField} mt-1`}>
                  <option value={MediaType.Movie}>{t("media.movie")}</option>
                  <option value={MediaType.Series}>{t("media.series")}</option>
                </select>
              </label>
              <label className="text-sm text-zinc-300">
                {t("media.slug")}
                <input {...register("slug")} className={`${mediaField} mt-1`} />
                {fieldError(errors.slug?.message)}
              </label>
              <label className="text-sm text-zinc-300">
                {t("media.year")}
                <input
                  {...register("year")}
                  inputMode="numeric"
                  className={`${mediaField} mt-1`}
                />
                {fieldError(errors.year?.message)}
              </label>
              <label className="text-sm text-zinc-300">
                {t("media.rating")}
                <input
                  {...register("rating")}
                  inputMode="decimal"
                  className={`${mediaField} mt-1`}
                />
                {fieldError(errors.rating?.message)}
              </label>
            </div>
          </section>
          <section className={`${mediaPanel} p-5 sm:p-6`}>
            <h2 className="text-xl font-semibold">{t("media.translations")}</h2>
            <div
              role="tablist"
              aria-label={t("media.languageTabs")}
              className="mt-5 flex gap-2"
            >
              {([UserLocale.Khmer, UserLocale.English] as const).map(
                (locale) => (
                  <button
                    key={locale}
                    role="tab"
                    aria-selected={tab === locale}
                    type="button"
                    onClick={() => setTab(locale)}
                    className={tab === locale ? mediaPrimary : mediaPill}
                  >
                    {locale === UserLocale.Khmer
                      ? t("media.khmer")
                      : t("media.english")}
                  </button>
                ),
              )}
            </div>
            <div className="mt-5 space-y-4">
              {tab === UserLocale.Khmer ? (
                <>
                  <label className="block text-sm text-zinc-300">
                    {t("media.titleField")}
                    <input
                      {...register("titleKm")}
                      className={`${mediaField} mt-1`}
                    />
                  </label>
                  <label className="block text-sm text-zinc-300">
                    {t("media.descriptionField")}
                    <textarea
                      {...register("descriptionKm")}
                      rows={5}
                      className={`${mediaField} mt-1`}
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="block text-sm text-zinc-300">
                    {t("media.titleField")}
                    <input
                      {...register("titleEn")}
                      className={`${mediaField} mt-1`}
                    />
                  </label>
                  <label className="block text-sm text-zinc-300">
                    {t("media.descriptionField")}
                    <textarea
                      {...register("descriptionEn")}
                      rows={5}
                      className={`${mediaField} mt-1`}
                    />
                  </label>
                </>
              )}
            </div>
            <p className="mt-3 text-xs text-zinc-500">
              {t("media.englishRequired")}
            </p>
          </section>
          <section className={`${mediaPanel} space-y-5 p-5 sm:p-6`}>
            <h2 className="text-xl font-semibold">{t("media.assets")}</h2>
            <div className="grid gap-5 md:grid-cols-2">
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
            {values.type === MediaType.Movie && (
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
          <section className={`${mediaPanel} space-y-4 p-5 sm:p-6`}>
            <h2 className="text-lg font-semibold">{t("media.genresTitle")}</h2>
            {genres.isPending ? (
              <p className="text-zinc-400">{t("media.loading")}</p>
            ) : genres.isError ? (
              <p className="text-red-300">{t("media.loadError")}</p>
            ) : genres.data.length === 0 ? (
              <p className="text-zinc-400">{t("media.noGenres")}</p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {genres.data.map((genre) => (
                  <label
                    key={genre.id}
                    className="flex items-center gap-3 rounded-xl p-2 hover:bg-white/5"
                  >
                    <input
                      type="checkbox"
                      checked={values.genreIds.includes(genre.id)}
                      onChange={(event) =>
                        setValue(
                          "genreIds",
                          event.target.checked
                            ? [...values.genreIds, genre.id]
                            : values.genreIds.filter(
                                (value) => value !== genre.id,
                              ),
                          { shouldDirty: true },
                        )
                      }
                      className="accent-[#6d4aff]"
                    />
                    <span>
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
              className="text-sm text-[#b5a7ff] hover:underline"
            >
              {t("media.manageGenres")}
            </Link>
          </section>
          <section className={`${mediaPanel} space-y-3 p-5 sm:p-6`}>
            <button
              type="submit"
              className={`${mediaPrimary} w-full`}
              disabled={status === "saving"}
            >
              {status === "saving"
                ? t("media.saving")
                : detail.data?.isPublished
                  ? t("media.saveChanges")
                  : t("media.saveDraft")}
            </button>
            {id && (
              <button
                type="button"
                className={`${mediaPill} w-full`}
                onClick={() => void togglePublish()}
                disabled={status === "saving" || publish.isPending}
              >
                {detail.data?.isPublished
                  ? t("media.unpublish")
                  : t("media.publish")}
              </button>
            )}
            {status === "saved" && (
              <p role="status" className="text-sm text-emerald-300">
                {t("media.saved")}
              </p>
            )}
            {status === "error" && (
              <p role="alert" className="text-sm text-red-300">
                {t("media.saveError")}
              </p>
            )}
            {publishValidation && (
              <p role="alert" className="text-sm text-red-300">
                {t(`media.validation.${publishValidation}`)}
              </p>
            )}
            <p className="text-xs text-zinc-500">{t("media.publishHelp")}</p>
          </section>
        </aside>
      </form>
      {id && detail.data?.type === MediaType.Series && (
        <div className="mt-6">
          <SeasonManager
            mediaId={id}
            isPublished={detail.data?.isPublished ?? false}
          />
        </div>
      )}
      {id && (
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
