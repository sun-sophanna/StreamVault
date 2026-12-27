import { useEffect, useRef, useState, type FormEvent } from "react";
import { Sheet, SheetContent, SheetTitle } from "../../components/ui/sheet";
import { X } from "lucide-react";
import { AgeRating, MediaType, QualityBadge } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import {
  useCatalogGenreTree,
  useCatalogSearch,
  useCatalogTrendingSearches,
} from "./api/hooks";
import type { CatalogSearchParams } from "./api/catalogApi";
import { catalogLanguage, imageUrl } from "./catalogUtils";
import { PosterGrid, PosterSkeleton } from "./CatalogCards";
import { CatalogEmpty, CatalogError } from "./CatalogStates";
import { formatNumber } from "../../lib/formatters";

const filterKeys = [
  "q",
  "genreIds",
  "subgenreIds",
  "type",
  "yearFrom",
  "yearTo",
  "ratingMin",
  "country",
  "language",
  "audioLanguage",
  "subtitleLanguage",
  "quality",
  "ageRating",
  "sort",
] as const;
type FilterKey = (typeof filterKeys)[number];
const parseList = (value: string | null) =>
  value?.split(",").filter(Boolean) ?? [];
const parseNumber = (value: string | null) =>
  value && Number.isFinite(Number(value)) ? Number(value) : undefined;

function CommitInput({
  value,
  onCommit,
  label,
  placeholder,
  type = "text",
  min,
  max,
  step,
}: {
  value: string;
  onCommit: (value: string) => void;
  label: string;
  placeholder?: string;
  type?: "text" | "number";
  min?: string;
  max?: string;
  step?: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <label className="sv-filter-group">
      {label}
      <input
        type={type}
        min={min}
        max={max}
        step={step}
        value={draft}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== value) onCommit(draft);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
    </label>
  );
}

export function CatalogSearchPage({
  fixedType,
}: { fixedType?: MediaType } = {}) {
  const { t, i18n } = useTranslation("catalog");
  const lang = catalogLanguage(i18n.language);
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState(params.get("q") ?? "");
  const [drawer, setDrawer] = useState(false);
  const more = useRef<HTMLDivElement>(null);
  const tree = useCatalogGenreTree(lang);
  const trending = useCatalogTrendingSearches();
  const query: CatalogSearchParams = {
    lang,
    q: params.get("q") || undefined,
    type:
      fixedType ??
      (params.get("type") === MediaType.Movie
        ? MediaType.Movie
        : params.get("type") === MediaType.Series
          ? MediaType.Series
          : undefined),
    genreIds: parseList(params.get("genreIds")),
    subgenreIds: parseList(params.get("subgenreIds")),
    yearFrom: parseNumber(params.get("yearFrom")),
    yearTo: parseNumber(params.get("yearTo")),
    ratingMin: parseNumber(params.get("ratingMin")),
    country: params.get("country") || undefined,
    language: params.get("language") || undefined,
    audioLanguage: params.get("audioLanguage") || undefined,
    subtitleLanguage: params.get("subtitleLanguage") || undefined,
    quality: (params.get("quality") || undefined) as QualityBadge | undefined,
    ageRating: (params.get("ageRating") || undefined) as AgeRating | undefined,
    sort: (params.get("sort") || "relevance") as CatalogSearchParams["sort"],
    limit: 24,
  };
  const results = useCatalogSearch(query);
  const items = results.data?.pages.flatMap((page) => page.items) ?? [];
  const total = results.data?.pages[0]?.total ?? 0;
  const active = filterKeys.filter(
    (key) =>
      key !== "sort" &&
      (key !== "type" || !fixedType) &&
      Boolean(params.get(key)),
  );
  useEffect(() => setDraft(params.get("q") ?? ""), [params]);
  useEffect(() => {
    const node = more.current;
    if (!node || !results.hasNextPage || results.isFetchingNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void results.fetchNextPage();
      },
      { rootMargin: "300px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [results.hasNextPage, results.isFetchingNextPage, results.fetchNextPage]);
  const set = (key: FilterKey, value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      if (
        key === "yearFrom" &&
        value &&
        Number(value) > Number(next.get("yearTo") ?? 2200)
      )
        next.set("yearTo", value);
      if (
        key === "yearTo" &&
        value &&
        Number(value) < Number(next.get("yearFrom") ?? 1888)
      )
        next.set("yearFrom", value);
      return next;
    });
  const toggle = (key: "genreIds" | "subgenreIds", id: string) => {
    const current = parseList(params.get(key));
    set(
      key,
      current.includes(id)
        ? current.filter((value) => value !== id).join(",")
        : [...current, id].join(","),
    );
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    set("q", draft.trim());
  };
  const filters = (
    <div className="sv-filter-content">
      <div className="sv-filter-head">
        <h2>{t("filters.title")}</h2>
        <button type="button" onClick={() => setParams({})}>
          {t("filters.clearAll")}
        </button>
      </div>
      <fieldset className="sv-filter-group">
        <legend>{t("filters.genre")}</legend>
        {tree.data?.map((genre) => (
          <div key={genre.id} className="sv-filter-genre">
            <label>
              <input
                type="checkbox"
                checked={query.genreIds?.includes(genre.id)}
                onChange={() => toggle("genreIds", genre.id)}
              />
              {genre.name}
              <small>{formatNumber(genre.count, lang)}</small>
            </label>
            {genre.subgenres.map((sub) => (
              <label key={sub.id} className="sv-filter-sub">
                <input
                  type="checkbox"
                  checked={query.subgenreIds?.includes(sub.id)}
                  onChange={() => toggle("subgenreIds", sub.id)}
                />
                {sub.name}
                <small>{formatNumber(sub.count, lang)}</small>
              </label>
            ))}
          </div>
        ))}
      </fieldset>
      {!fixedType && (
        <label className="sv-filter-group">
          {t("filters.type")}
          <select
            value={query.type ?? ""}
            onChange={(event) => set("type", event.target.value)}
          >
            <option value="">{t("filters.allTypes")}</option>
            <option value="movie">{t("meta.movie")}</option>
            <option value="series">{t("meta.series")}</option>
          </select>
        </label>
      )}
      <fieldset className="sv-filter-group">
        <legend>{t("filters.yearRange")}</legend>
        <div className="sv-filter-pair">
          <CommitInput
            label={t("filters.from")}
            type="number"
            min="1888"
            max="2200"
            value={params.get("yearFrom") ?? ""}
            onCommit={(value) => set("yearFrom", value)}
          />
          <CommitInput
            label={t("filters.to")}
            type="number"
            min="1888"
            max="2200"
            value={params.get("yearTo") ?? ""}
            onCommit={(value) => set("yearTo", value)}
          />
        </div>
        <input
          type="range"
          min="1950"
          max="2035"
          value={query.yearFrom ?? 1950}
          aria-label={t("filters.from")}
          onChange={(event) => set("yearFrom", event.target.value)}
        />
        <input
          type="range"
          min="1950"
          max="2035"
          value={query.yearTo ?? 2035}
          aria-label={t("filters.to")}
          onChange={(event) => set("yearTo", event.target.value)}
        />
      </fieldset>
      <CommitInput
        label={t("filters.ratingMin")}
        type="number"
        min="0"
        max="10"
        step="0.1"
        value={params.get("ratingMin") ?? ""}
        onCommit={(value) => set("ratingMin", value)}
      />
      {(
        ["country", "language", "audioLanguage", "subtitleLanguage"] as const
      ).map((key) => (
        <CommitInput
          key={key}
          label={t(`filters.${key}`)}
          value={params.get(key) ?? ""}
          onCommit={(value) =>
            set(
              key,
              key === "country"
                ? value.trim().toUpperCase()
                : value.trim().toLowerCase(),
            )
          }
          placeholder={t(`filters.${key}Hint`)}
        />
      ))}
      <label className="sv-filter-group">
        {t("filters.quality")}
        <select
          value={query.quality ?? ""}
          onChange={(event) => set("quality", event.target.value)}
        >
          <option value="">{t("filters.any")}</option>
          {Object.values(QualityBadge).map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <label className="sv-filter-group">
        {t("filters.ageRating")}
        <select
          value={query.ageRating ?? ""}
          onChange={(event) => set("ageRating", event.target.value)}
        >
          <option value="">{t("filters.any")}</option>
          {Object.values(AgeRating).map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
  return (
    <main className="sv-page sv-search-page">
      <header className={fixedType ? "sv-page-intro sv-browse-intro" : "sv-page-intro"}>
        {fixedType && (items[0]?.backdropFileId ?? items[0]?.posterFileId) && (
          <img
            src={imageUrl((items[0].backdropFileId ?? items[0].posterFileId)!, items[0].backdropFileId ? "image" : "thumbnail")}
            alt=""
            className="sv-browse-backdrop"
          />
        )}
        <span className="sv-overline">
          {t(fixedType ? "browse.eyebrow" : "search.eyebrow")}
        </span>
        <h1>
          {fixedType === MediaType.Movie
            ? t("browse.movies")
            : fixedType === MediaType.Series
              ? t("browse.series")
              : t("search.title")}
        </h1>
        <p>
          {fixedType === MediaType.Movie
            ? t("browse.moviesHelp")
            : fixedType === MediaType.Series
              ? t("browse.seriesHelp")
              : t("search.description")}
        </p>
      </header>
      {!fixedType && <form onSubmit={submit} className="sv-search-page-form">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("search.placeholder")}
          aria-label={t("search.label")}
        />
        <button type="submit" className="sv-pill sv-pill-accent">
          {t("actions.search")}
        </button>
      </form>}
      {!fixedType && <nav className="sv-mobile-browse-links" aria-label={t("browse.eyebrow")}>
        <Link to="/movies" className="sv-pill">{t("browse.movies")}</Link>
        <Link to="/series" className="sv-pill">{t("browse.series")}</Link>
        <Link to="/new" className="sv-pill">{t("listing.new")}</Link>
      </nav>}
      {fixedType && (
        <div className="sv-browse-filterbar" aria-label={t("filters.genre")}>
          <div className="sv-browse-genres">
            <button type="button" className={!query.genreIds?.length ? "active" : ""}
              aria-pressed={!query.genreIds?.length} onClick={() => set("genreIds", "")}>{t("filters.any")}</button>
            {tree.data?.slice(0, 8).map((genre) => (
              <button key={genre.id} type="button" className={query.genreIds?.includes(genre.id) ? "active" : ""}
                aria-pressed={query.genreIds?.includes(genre.id) ?? false} onClick={() => toggle("genreIds", genre.id)}>{genre.name}</button>
            ))}
          </div>
          <button type="button" className="sv-browse-more" onClick={() => setDrawer(true)}>
            {t("filters.title")}{active.length ? ` · ${formatNumber(active.length, lang)}` : ""}
          </button>
        </div>
      )}
      <div className="sv-search-layout">
        <div className="sv-search-results">
          <div className="sv-results-toolbar">
            <button
              type="button"
              className={fixedType ? "hidden" : "sv-pill sv-filter-trigger"}
              onClick={() => setDrawer(true)}
            >
              {t("filters.title")}
            </button>
            <p>
              {t("search.resultCount", {
                formatted: formatNumber(total, lang),
              })}
            </p>
            <label>
              {t("filters.sort")}
              <select
                value={query.sort}
                onChange={(event) => set("sort", event.target.value)}
              >
                {(
                  ["relevance", "newest", "rating", "popular", "title"] as const
                ).map((sort) => (
                  <option key={sort} value={sort}>
                    {t(`filters.sortOptions.${sort}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {active.length > 0 && (
            <div className="sv-filter-chips">
              {active.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => set(key, "")}
                  className="sv-chip"
                >
                  {t(
                    `filters.${key === "genreIds" || key === "subgenreIds" ? "genre" : key}`,
                  )}
                  :{" "}
                  {key === "genreIds" || key === "subgenreIds"
                    ? parseList(params.get(key))
                        .map(
                          (id) =>
                            tree.data
                              ?.flatMap((genre) => [genre, ...genre.subgenres])
                              .find((genre) => genre.id === id)?.name ?? id,
                        )
                        .join(", ")
                    : params.get(key)}{" "}
                  <span aria-hidden="true">×</span>
                </button>
              ))}
              <button
                type="button"
                className="sv-clear-link"
                onClick={() => setParams({})}
              >
                {t("filters.clearAll")}
              </button>
            </div>
          )}
          {results.isPending ? (
            <PosterSkeleton count={12} />
          ) : results.isError ? (
            <CatalogError retry={() => void results.refetch()} />
          ) : items.length ? (
            <>
              <PosterGrid items={items} />
              <div ref={more} className="sv-load-more">
                {results.hasNextPage && (
                  <button
                    type="button"
                    className="sv-pill"
                    onClick={() => void results.fetchNextPage()}
                    disabled={results.isFetchingNextPage}
                  >
                    {results.isFetchingNextPage
                      ? t("states.loadingMore")
                      : t("actions.loadMore")}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <CatalogEmpty
                title={t("states.noMatches")}
                description={t("states.tryFilters")}
              />
              <div className="sv-trending-queries">
                <h2>{t("search.trending")}</h2>
                {trending.data?.slice(0, 5).map((item) => (
                  <button
                    type="button"
                    key={item.query}
                    className="sv-chip"
                    onClick={() => set("q", item.query)}
                  >
                    {item.query}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      <Sheet open={drawer} onOpenChange={setDrawer}>
        <SheetContent side="left" showCloseButton={false} className="w-[min(90vw,420px)] overflow-y-auto bg-background p-5">
          <SheetTitle>{t("filters.title")}</SheetTitle>
          <button type="button" onClick={() => setDrawer(false)} aria-label={t("actions.close")}
            className="absolute right-4 top-4 rounded-lg p-2 hover:bg-muted/20"><X size={18} /></button>
          {filters}
        </SheetContent>
      </Sheet>
    </main>
  );
}
