import { useEffect, useRef, useState, type FormEvent } from "react";
import { MediaType } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { useCatalogGenres, useCatalogPages } from "./api/hooks";
import { catalogLanguage } from "./catalogUtils";
import { PosterGrid, PosterSkeleton } from "./CatalogCards";
import { CatalogEmpty, CatalogError } from "./CatalogStates";

function useDebouncedValue(value: string, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function LoadMore({
  hasNextPage,
  isFetching,
  onLoad,
}: {
  hasNextPage: boolean;
  isFetching: boolean;
  onLoad: () => void;
}) {
  const { t } = useTranslation("catalog");
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = target.current;
    if (
      !node ||
      !hasNextPage ||
      isFetching ||
      !("IntersectionObserver" in window)
    )
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) onLoad();
      },
      { rootMargin: "300px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetching, onLoad]);
  if (!hasNextPage) return null;
  return (
    <div ref={target} className="flex justify-center py-8">
      <button
        type="button"
        onClick={onLoad}
        disabled={isFetching}
        className="rounded-full border border-white/15 px-6 py-2.5 text-sm font-semibold hover:bg-white/10 disabled:opacity-50"
      >
        {isFetching ? t("states.loadingMore") : t("actions.loadMore")}
      </button>
    </div>
  );
}

function BrowseContent({
  type,
  query,
  genre,
}: {
  type?: MediaType;
  query?: string;
  genre?: string;
}) {
  const { t, i18n } = useTranslation("catalog");
  const lang = catalogLanguage(i18n.language);
  const pages = useCatalogPages({
    lang,
    type,
    q: query || undefined,
    genre: genre || undefined,
  });
  const items = pages.data?.pages.flatMap((page) => page.items) ?? [];
  if (pages.isPending) return <PosterSkeleton count={12} />;
  if (pages.isError) return <CatalogError retry={() => void pages.refetch()} />;
  if (!items.length)
    return (
      <CatalogEmpty
        title={t("states.noMatches")}
        description={t("states.tryFilters")}
      />
    );
  return (
    <>
      <PosterGrid items={items} />
      <LoadMore
        hasNextPage={Boolean(pages.hasNextPage)}
        isFetching={pages.isFetchingNextPage}
        onLoad={() => void pages.fetchNextPage()}
      />
    </>
  );
}

function GenreFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t, i18n } = useTranslation("catalog");
  const genres = useCatalogGenres(catalogLanguage(i18n.language));
  return (
    <label className="text-sm text-zinc-300">
      <span className="sr-only">{t("filters.genre")}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-44 rounded-full border border-white/15 bg-[#191722] px-4 py-2.5 outline-none focus:border-[#6d4aff]"
      >
        <option value="">{t("filters.allGenres")}</option>
        {genres.data?.map((genre) => (
          <option key={genre.id} value={genre.slug}>
            {genre.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CatalogBrowsePage({ type }: { type: MediaType }) {
  const { t } = useTranslation("catalog");
  const [params, setParams] = useSearchParams();
  const genre = params.get("genre") ?? "";
  const changeGenre = (value: string) =>
    setParams(value ? { genre: value } : {}, { replace: true });
  return (
    <main className="mx-auto min-h-[70vh] max-w-7xl px-5 py-10 sm:px-8 lg:px-12">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#ab9aff]">
            {t("browse.eyebrow")}
          </p>
          <h1 className="mt-3 text-4xl font-semibold">
            {type === MediaType.Movie ? t("browse.movies") : t("browse.series")}
          </h1>
          <p className="mt-2 text-zinc-400">
            {type === MediaType.Movie
              ? t("browse.moviesHelp")
              : t("browse.seriesHelp")}
          </p>
        </div>
        <GenreFilter value={genre} onChange={changeGenre} />
      </div>
      <BrowseContent type={type} genre={genre} />
    </main>
  );
}

export function CatalogSearchPage() {
  const { t } = useTranslation("catalog");
  const [params, setParams] = useSearchParams();
  const urlQuery = params.get("q") ?? "";
  const [draft, setDraft] = useState(urlQuery);
  const debounced = useDebouncedValue(draft.trim());
  const genre = params.get("genre") ?? "";
  const typeValue = params.get("type");
  const type =
    typeValue === MediaType.Movie || typeValue === MediaType.Series
      ? typeValue
      : undefined;
  useEffect(() => setDraft(urlQuery), [urlQuery]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (draft.trim()) updated.set("q", draft.trim());
        else updated.delete("q");
        return updated;
      },
      { replace: true },
    );
  };
  const changeFilter = (key: "genre" | "type", value: string) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (value) updated.set(key, value);
        else updated.delete(key);
        return updated;
      },
      { replace: true },
    );
  return (
    <main className="mx-auto min-h-[70vh] max-w-7xl px-5 py-10 sm:px-8 lg:px-12">
      <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#ab9aff]">
        {t("search.eyebrow")}
      </p>
      <h1 className="mt-3 text-4xl font-semibold">{t("search.title")}</h1>
      <p className="mt-2 text-zinc-400">{t("search.description")}</p>
      <form onSubmit={submit} className="mt-8 flex flex-wrap gap-3">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("search.placeholder")}
          aria-label={t("search.label")}
          className="min-w-60 flex-1 rounded-2xl border border-white/15 bg-[#191722] px-5 py-3 outline-none focus:border-[#6d4aff]"
        />
        <button
          type="submit"
          className="rounded-full bg-[#6d4aff] px-5 py-2.5 font-semibold hover:bg-[#8062ff]"
        >
          {t("actions.search")}
        </button>
        <select
          value={type ?? ""}
          onChange={(event) => changeFilter("type", event.target.value)}
          aria-label={t("filters.type")}
          className="rounded-full border border-white/15 bg-[#191722] px-4 py-2.5 outline-none focus:border-[#6d4aff]"
        >
          <option value="">{t("filters.allTypes")}</option>
          <option value={MediaType.Movie}>{t("meta.movie")}</option>
          <option value={MediaType.Series}>{t("meta.series")}</option>
        </select>
        <GenreFilter
          value={genre}
          onChange={(value) => changeFilter("genre", value)}
        />
      </form>
      <div className="mt-9">
        <BrowseContent query={debounced} genre={genre} type={type} />
      </div>
    </main>
  );
}
