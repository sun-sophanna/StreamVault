import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { UserLocale } from "@streamvault/shared";
import { z } from "zod";
import {
  useAdminGenre,
  useAdminGenres,
  useCreateGenre,
  useDeleteGenre,
  useDeleteGenreTranslation,
  useSetGenreTranslation,
  useUpdateGenre,
} from "./api/hooks";
import type { Genre } from "./api/mediaApi";
import { mediaField, mediaPanel, mediaPill, mediaPrimary } from "./mediaStyles";

function GenreRow({ genre }: { genre: Genre }) {
  const { t } = useTranslation("admin");
  const detail = useAdminGenre(genre.id);
  const update = useUpdateGenre();
  const setTranslation = useSetGenreTranslation();
  const deleteTranslation = useDeleteGenreTranslation();
  const remove = useDeleteGenre();
  const [slug, setSlug] = useState(genre.slug);
  const [en, setEn] = useState("");
  const [km, setKm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!detail.data) return;
    setSlug(detail.data.slug);
    setEn(
      detail.data.translations?.find((row) => row.locale === UserLocale.English)
        ?.name ?? "",
    );
    setKm(
      detail.data.translations?.find((row) => row.locale === UserLocale.Khmer)
        ?.name ?? "",
    );
  }, [detail.data]);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const parsed = z
      .object({
        slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        en: z.string().trim().min(1),
        km: z.string(),
      })
      .safeParse({ slug, en, km });
    if (!parsed.success) {
      setError(t("media.validation.genre"));
      return;
    }
    setBusy(true);
    try {
      await update.mutateAsync({ id: genre.id, slug: parsed.data.slug });
      await setTranslation.mutateAsync({
        genreId: genre.id,
        locale: UserLocale.English,
        name: parsed.data.en,
      });
      if (parsed.data.km.trim())
        await setTranslation.mutateAsync({
          genreId: genre.id,
          locale: UserLocale.Khmer,
          name: parsed.data.km.trim(),
        });
      else if (
        detail.data?.translations?.some(
          (row) => row.locale === UserLocale.Khmer,
        )
      )
        await deleteTranslation.mutateAsync({
          genreId: genre.id,
          locale: UserLocale.Khmer,
        });
    } catch {
      setError(t("media.actionError"));
    } finally {
      setBusy(false);
    }
  };
  const deleteGenre = async () => {
    if (!window.confirm(t("media.deleteGenreConfirm", { name: en || slug })))
      return;
    try {
      await remove.mutateAsync(genre.id);
    } catch {
      setError(t("media.actionError"));
    }
  };
  return (
    <form
      onSubmit={(event) => void save(event)}
      className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 lg:grid-cols-[1fr_1fr_1fr_auto]"
    >
      <label className="text-sm text-zinc-400">
        {t("media.slug")}
        <input
          className={`${mediaField} mt-1`}
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
        />
      </label>
      <label className="text-sm text-zinc-400">
        {t("media.englishName")}
        <input
          className={`${mediaField} mt-1`}
          value={en}
          onChange={(event) => setEn(event.target.value)}
        />
      </label>
      <label className="text-sm text-zinc-400">
        {t("media.khmerName")}
        <input
          className={`${mediaField} mt-1`}
          value={km}
          onChange={(event) => setKm(event.target.value)}
        />
      </label>
      <div className="flex items-end gap-2">
        <button type="submit" className={mediaPill} disabled={busy}>
          {t("media.save")}
        </button>
        <button
          type="button"
          className={`${mediaPill} text-red-300`}
          onClick={() => void deleteGenre()}
          disabled={busy}
        >
          {t("media.delete")}
        </button>
      </div>
      {error && (
        <p className="text-sm text-red-300 lg:col-span-4" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function GenresPanel() {
  const { t } = useTranslation("admin");
  const genres = useAdminGenres();
  const create = useCreateGenre();
  const setTranslation = useSetGenreTranslation();
  const [slug, setSlug] = useState("");
  const [en, setEn] = useState("");
  const [km, setKm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const parsed = z
      .object({
        slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        en: z.string().trim().min(1),
        km: z.string(),
      })
      .safeParse({ slug, en, km });
    if (!parsed.success) {
      setError(t("media.validation.genre"));
      return;
    }
    setBusy(true);
    try {
      const genre = await create.mutateAsync(parsed.data.slug);
      await setTranslation.mutateAsync({
        genreId: genre.id,
        locale: UserLocale.English,
        name: parsed.data.en,
      });
      if (parsed.data.km.trim())
        await setTranslation.mutateAsync({
          genreId: genre.id,
          locale: UserLocale.Khmer,
          name: parsed.data.km.trim(),
        });
      setSlug("");
      setEn("");
      setKm("");
    } catch {
      setError(t("media.actionError"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={`${mediaPanel} space-y-5 p-5 sm:p-6`}>
      <div>
        <h2 className="text-xl font-semibold">{t("media.genresTitle")}</h2>
        <p className="text-sm text-zinc-400">{t("media.genresHelp")}</p>
      </div>
      <form
        onSubmit={(event) => void submit(event)}
        className="grid gap-3 lg:grid-cols-[1fr_1fr_1fr_auto]"
      >
        <label className="text-sm text-zinc-400">
          {t("media.slug")}
          <input
            className={`${mediaField} mt-1`}
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
          />
        </label>
        <label className="text-sm text-zinc-400">
          {t("media.englishName")}
          <input
            className={`${mediaField} mt-1`}
            value={en}
            onChange={(event) => setEn(event.target.value)}
          />
        </label>
        <label className="text-sm text-zinc-400">
          {t("media.khmerName")}
          <input
            className={`${mediaField} mt-1`}
            value={km}
            onChange={(event) => setKm(event.target.value)}
          />
        </label>
        <div className="flex items-end">
          <button className={mediaPrimary} disabled={busy}>
            {t("media.addGenre")}
          </button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-300 lg:col-span-4">
            {error}
          </p>
        )}
      </form>
      {genres.isPending ? (
        <p className="text-zinc-400">{t("media.loading")}</p>
      ) : genres.isError ? (
        <p role="alert" className="text-red-300">
          {t("media.loadError")}
        </p>
      ) : genres.data.length === 0 ? (
        <p className="text-zinc-400">{t("media.noGenres")}</p>
      ) : (
        <div className="space-y-3">
          {genres.data.map((genre) => (
            <GenreRow key={genre.id} genre={genre} />
          ))}
        </div>
      )}
    </section>
  );
}
