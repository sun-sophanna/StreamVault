import { useEffect, useRef } from "react";
import { MediaType, QualityBadge } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Button } from "../../components/ui/button";
import { useCatalogGenreTree, useCatalogSearch } from "./api/hooks";
import { catalogLanguage } from "./catalogUtils";
import { PosterGrid, PosterSkeleton } from "./CatalogCards";
import { CatalogEmpty, CatalogError } from "./CatalogStates";
import { formatNumber } from "../../lib/formatters";
import type { CatalogSearchParams } from "./api/catalogApi";

interface Props { type?: MediaType; kind?: "new" | "genre"; slug?: string }
const sortValues = ["popular", "rating", "newest", "upcoming"] as const;
type SortValue = typeof sortValues[number];

export function CatalogListingPage({ type, kind, slug }: Props) {
  const { t, i18n } = useTranslation("catalog");
  const lang = catalogLanguage(i18n.language);
  const [params, setParams] = useSearchParams();
  const tree = useCatalogGenreTree(lang);
  const genre = tree.data?.find((entry) => entry.slug === slug);
  const selectedGenre = params.get("genre") ?? "";
  const selectedSubgenre = params.get("subgenre") ?? "";
  const currentYear = new Date().getFullYear();
  const sort = (sortValues.find((value) => value === params.get("sort")) ?? (kind === "new" ? "newest" : "popular")) as SortValue;
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const infinite = params.get("view") === "infinite";
  const more = useRef<HTMLDivElement>(null);
  const query: CatalogSearchParams = {
    lang, type,
    genreIds: kind === "genre" && genre && !selectedSubgenre ? [genre.id] : selectedGenre && !selectedSubgenre ? [selectedGenre] : [],
    subgenreIds: selectedSubgenre ? [selectedSubgenre] : [],
    yearFrom: sort === "upcoming" ? currentYear + 1 : params.get("year") ? Number(params.get("year")) : undefined,
    yearTo: sort === "upcoming" ? undefined : params.get("year") ? Number(params.get("year")) : undefined,
    country: params.get("country") || undefined,
    quality: (params.get("quality") || undefined) as QualityBadge | undefined,
    sort: sort === "upcoming" ? "newest" : sort,
    limit: 24,
  };
  const results = useCatalogSearch(query, kind !== "genre" || Boolean(genre));
  const pages = results.data?.pages ?? [];
  const total = pages[0]?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 24));
  const items = infinite ? pages.flatMap((entry) => entry.items) : pages[page - 1]?.items ?? [];
  const activeFilters = ["genre", "subgenre", "year", "country", "quality"].some((key) => params.has(key));
  useEffect(() => {
    if (!infinite && page > pages.length && results.hasNextPage && !results.isFetchingNextPage) void results.fetchNextPage();
  }, [infinite, page, pages.length, results.hasNextPage, results.isFetchingNextPage, results.fetchNextPage]);
  useEffect(() => {
    const node = more.current;
    if (!infinite || !node || !results.hasNextPage || results.isFetchingNextPage) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void results.fetchNextPage();
    }, { rootMargin: "300px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [infinite, results.hasNextPage, results.isFetchingNextPage, results.fetchNextPage]);
  const set = (key: string, value: string) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== "page") next.delete("page");
    if (key === "genre") next.delete("subgenre");
    return next;
  });
  const heading = kind === "genre" ? genre?.name ?? t("filters.genre")
    : kind === "new" ? t("listing.new")
      : type === MediaType.Series ? t("browse.series") : t("browse.movies");
  const genreOptions = kind === "genre" && genre ? [genre] : tree.data ?? [];
  const pagination = Array.from({ length: Math.min(5, totalPages) }, (_, index) =>
    Math.max(1, Math.min(page - 2, totalPages - 4)) + index).filter((number) => number <= totalPages);
  return <main className="sv-listing-page sv-page">
    <header className="sv-listing-header">
      <div><h1>{heading}</h1><p>{t("listing.pageCount", {
        page: formatNumber(page, lang), total: formatNumber(totalPages, lang),
      })}</p></div>
      <div className="sv-sort-pills" role="group" aria-label={t("filters.sort")}>
        {sortValues.map((value) => <Button key={value} type="button" variant={sort === value ? "default" : "ghost"}
          aria-pressed={sort === value} onClick={() => set("sort", value)}>{t(`listing.sort.${value}`)}</Button>)}
      </div>
    </header>
    <div className="sv-listing-filters">
      <label>{t("filters.genre")}<select value={selectedSubgenre || selectedGenre || (kind === "genre" ? genre?.id ?? "" : "")}
        onChange={(event) => {
          const value = event.target.value;
          const parent = genreOptions.find((entry) => entry.id === value);
          if (parent) { set("genre", kind === "genre" ? "" : value); set("subgenre", ""); }
          else if (value) { set("subgenre", value); }
          else { set("genre", ""); set("subgenre", ""); }
        }}>
        <option value="">{t("filters.allGenres")}</option>
        {genreOptions.map((entry) => <optgroup key={entry.id} label={entry.name}>
          <option value={entry.id}>{entry.name}</option>
          {entry.subgenres.map((sub) => <option key={sub.id} value={sub.id}>↳ {sub.name}</option>)}
        </optgroup>)}
      </select></label>
      <label>{t("filters.yearRange")}<select value={params.get("year") ?? ""} onChange={(event) => set("year", event.target.value)}>
        <option value="">{t("filters.any")}</option>
        {(pages[0]?.facets.years ?? []).map((facet) => facet.year && <option key={facet.year} value={facet.year}>{formatNumber(facet.year, lang)}</option>)}
      </select></label>
      <label>{t("filters.country")}<select value={params.get("country") ?? ""} onChange={(event) => set("country", event.target.value)}>
        <option value="">{t("filters.any")}</option>
        {(pages[0]?.facets.countries ?? []).map((facet) => facet.country && <option key={facet.country} value={facet.country}>{facet.country}</option>)}
      </select></label>
      <label>{t("filters.quality")}<select value={params.get("quality") ?? ""} onChange={(event) => set("quality", event.target.value)}>
        <option value="">{t("filters.any")}</option>
        {Object.values(QualityBadge).map((value) => <option key={value} value={value}>{value}</option>)}
      </select></label>
      <label>{t("filters.sort")}<select value={sort} onChange={(event) => set("sort", event.target.value)}>
        {sortValues.map((value) => <option key={value} value={value}>{t(`listing.sort.${value}`)}</option>)}
      </select></label>
      {activeFilters && <Button type="button" variant="outline" onClick={() => setParams((current) => {
        const next = new URLSearchParams(current);
        ["genre", "subgenre", "year", "country", "quality", "page"].forEach((key) => next.delete(key));
        return next;
      })}>{t("filters.clearAll")}</Button>}
    </div>
    {tree.isPending ? <PosterSkeleton count={16} />
      : tree.isError ? <CatalogError retry={() => void tree.refetch()} />
      : kind === "genre" && !genre ? <CatalogEmpty title={t("states.noMatches")} />
      : results.isPending || (!infinite && page > pages.length && results.isFetchingNextPage) ? <PosterSkeleton count={16} />
      : results.isError ? <CatalogError retry={() => void results.refetch()} />
        : !items.length ? <CatalogEmpty title={t("states.noMatches")} description={t("states.tryFilters")} />
          : <PosterGrid items={items} />}
    {total > 24 && <div className="sv-listing-pagination" ref={more}>
      {!infinite && <nav aria-label={t("listing.pagination")} className="sv-page-numbers">
        {pagination.map((number) => <Button key={number} type="button" variant={number === page ? "default" : "outline"}
          aria-current={number === page ? "page" : undefined} onClick={() => set("page", String(number))}>{formatNumber(number, lang)}</Button>)}
      </nav>}
      <Button type="button" variant="ghost" onClick={() => set("view", infinite ? "" : "infinite")}>
        {t(infinite ? "listing.paged" : "listing.infinite")}
      </Button>
      {infinite && results.hasNextPage && <Button type="button" variant="outline" disabled={results.isFetchingNextPage}
        onClick={() => void results.fetchNextPage()}>{results.isFetchingNextPage ? t("states.loadingMore") : t("actions.loadMore")}</Button>}
    </div>}
  </main>;
}
