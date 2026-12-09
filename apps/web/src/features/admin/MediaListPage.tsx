import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MediaType, UserLocale } from "@streamvault/shared";
import { formatDate } from "../../lib/formatters";
import type { SupportedLanguage } from "../../i18n";
import { useAdminMedia, useDeleteMedia, usePublishMedia } from "./api/hooks";
import type { Media } from "./api/mediaApi";
import { GenresPanel } from "./GenresPanel";
import { mediaField, mediaPanel, mediaPill, mediaPrimary } from "./mediaStyles";

const apiBase = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export function MediaListPage() {
  const { t, i18n } = useTranslation("admin");
  const language: SupportedLanguage = i18n.language.startsWith("en")
    ? "en"
    : "km";
  const locale = language === "km" ? UserLocale.Khmer : UserLocale.English;
  const [query, setQuery] = useState("");
  const [type, setType] = useState<MediaType | "all">("all");
  const [showGenres, setShowGenres] = useState(false);
  const [actionError, setActionError] = useState(false);
  const media = useAdminMedia();
  const publish = usePublishMedia();
  const remove = useDeleteMedia();
  const filtered = useMemo(
    () =>
      (media.data ?? []).filter((item) => {
        if (type !== "all" && item.type !== type) return false;
        const search = query.trim().toLowerCase();
        return (
          !search ||
          item.slug.includes(search) ||
          item.translations.some((translation) =>
            translation.title.toLowerCase().includes(search),
          )
        );
      }),
    [media.data, query, type],
  );
  const titleOf = (item: Media) =>
    item.translations.find((row) => row.locale === locale)?.title ??
    item.translations.find((row) => row.locale === UserLocale.English)?.title ??
    item.slug;
  const toggle = async (item: Media) => {
    setActionError(false);
    try {
      await publish.mutateAsync({
        id: item.id,
        isPublished: !item.isPublished,
      });
    } catch {
      setActionError(true);
    }
  };
  const deleteItem = async (item: Media) => {
    if (!window.confirm(t("media.deleteConfirm", { title: titleOf(item) })))
      return;
    setActionError(false);
    try {
      await remove.mutateAsync(item.id);
    } catch {
      setActionError(true);
    }
  };
  return (
    <main className="mx-auto max-w-7xl px-6 py-10 sm:px-8 lg:px-12">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <Link to="/admin" className="text-sm text-[#b5a7ff] hover:underline">
            {t("media.back")}
          </Link>
          <p className="mt-5 text-xs font-bold tracking-[0.24em] text-[#a99aff]">
            {t("eyebrow")}
          </p>
          <h1 className="mt-2 text-4xl font-semibold">{t("media.title")}</h1>
          <p className="mt-3 text-zinc-400">{t("media.description")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={mediaPill}
            onClick={() => setShowGenres((value) => !value)}
          >
            {t("media.manageGenres")}
          </button>
          <Link to="/admin/media/new" className={mediaPrimary}>
            {t("media.create")}
          </Link>
        </div>
      </div>
      {showGenres && (
        <div className="mt-8">
          <GenresPanel />
        </div>
      )}
      <div className={`${mediaPanel} mt-8 p-5 sm:p-6`}>
        <div className="flex flex-wrap gap-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={`${mediaField} min-w-52 flex-1`}
            placeholder={t("media.search")}
            aria-label={t("media.search")}
          />
          <select
            value={type}
            onChange={(event) =>
              setType(event.target.value as MediaType | "all")
            }
            className={`${mediaField} w-auto min-w-40`}
            aria-label={t("media.typeFilter")}
          >
            <option value="all">{t("media.allTypes")}</option>
            <option value={MediaType.Movie}>{t("media.movie")}</option>
            <option value={MediaType.Series}>{t("media.series")}</option>
          </select>
        </div>
        {actionError && (
          <p role="alert" className="mt-4 text-sm text-red-300">
            {t("media.actionError")}
          </p>
        )}
        {media.isPending ? (
          <p className="py-14 text-center text-zinc-400">
            {t("media.loading")}
          </p>
        ) : media.isError ? (
          <div className="py-14 text-center text-red-300">
            {t("media.loadError")}{" "}
            <button
              type="button"
              className="ml-2 underline"
              onClick={() => void media.refetch()}
            >
              {t("media.retry")}
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-14 text-center text-zinc-400">
            {query || type !== "all" ? t("media.noResults") : t("media.empty")}
          </p>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
              >
                <div className="relative h-44 bg-gradient-to-br from-[#32265c] to-[#0c0a14]">
                  {item.posterFileId && (
                    <img
                      src={`${apiBase}/files/${item.posterFileId}/image`}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span
                    className={`absolute top-3 right-3 rounded-full px-3 py-1 text-xs font-semibold ${item.isPublished ? "bg-emerald-500/90 text-white" : "bg-black/70 text-zinc-200"}`}
                  >
                    {item.isPublished ? t("media.published") : t("media.draft")}
                  </span>
                </div>
                <div className="space-y-3 p-5">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#b5a7ff]">
                      {item.type === MediaType.Movie
                        ? t("media.movie")
                        : t("media.series")}
                    </p>
                    <h2 className="mt-1 break-words text-lg font-semibold">
                      {titleOf(item)}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      {item.slug} ·{" "}
                      {formatDate(new Date(item.createdAt), language)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link className={mediaPill} to={`/admin/media/${item.id}`}>
                      {t("media.edit")}
                    </Link>
                    <button
                      type="button"
                      className={mediaPill}
                      disabled={publish.isPending}
                      onClick={() => void toggle(item)}
                    >
                      {item.isPublished
                        ? t("media.unpublish")
                        : t("media.publish")}
                    </button>
                    <button
                      type="button"
                      className={`${mediaPill} text-red-300`}
                      disabled={remove.isPending}
                      onClick={() => void deleteItem(item)}
                    >
                      {t("media.delete")}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
