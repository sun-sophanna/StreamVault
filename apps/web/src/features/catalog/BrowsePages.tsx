import { MediaType } from "@streamvault/shared";
import { ArrowRight, Play, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth/AuthProvider";
import { useCatalogGenres, useCatalogHome, useCatalogPages } from "./api/hooks";
import { catalogLanguage, imageUrl } from "./catalogUtils";
import { PosterGrid, PosterRow, PosterSkeleton } from "./CatalogCards";
import { CatalogEmpty, CatalogError } from "./CatalogStates";
import { CatalogSearchPage } from "./SearchPage";
import type { CatalogMedia } from "./api/catalogApi";

function Spotlight({ item, type }: { item: CatalogMedia; type: MediaType }) {
  const { t } = useTranslation("catalog");
  const image = item.backdropFileId ?? item.posterFileId;
  return <section className="sv-browse-spotlight" aria-label={t("hero.featured")}>
    {image && <img src={imageUrl(image, item.backdropFileId ? "image" : "thumbnail")} alt=""
      className="sv-browse-spotlight-image" />}
    <div className="sv-browse-spotlight-shade" aria-hidden="true" />
    <div className="sv-browse-spotlight-copy">
      <span className="sv-browse-spotlight-label">{t("hero.featured")} · {type === MediaType.Movie ? t("meta.movie") : t("meta.series")}</span>
      <h2>{item.title}</h2>
      <p>{item.description}</p>
      <div className="sv-browse-spotlight-actions">
        <Link to={`/watch/${encodeURIComponent(item.slug)}`} className="sv-browse-play"><Play size={18} fill="currentColor" />{t("actions.play")}</Link>
        <Link to={`/title/${encodeURIComponent(item.slug)}`} className="sv-browse-details">{t("actions.moreInfo")}<ArrowRight size={18} /></Link>
      </div>
    </div>
  </section>;
}

function BrowseLanding({ type }: { type: MediaType }) {
  const { t, i18n } = useTranslation("catalog");
  const { user } = useAuth();
  const lang = catalogLanguage(i18n.language);
  const catalog = useCatalogPages({ lang, type, limit: 24 });
  const home = useCatalogHome(lang, user?.id ?? null);
  const genres = useCatalogGenres(lang);
  const items = catalog.data?.pages.flatMap((page) => page.items) ?? [];
  const trending = home.data?.trending.filter((item) => item.type === type) ?? [];
  const recent = home.data?.new.filter((item) => item.type === type) ?? [];
  const featured = home.data?.featured.find((item) => item.type === type) ?? trending[0] ?? items[0];
  const searchPath = `/search?type=${encodeURIComponent(type)}`;
  return <main className="sv-browse-page mx-auto max-w-[96rem] space-y-10 px-4 py-7 sm:space-y-12 sm:px-8 lg:px-12">
    <header className="sv-browse-heading">
      <div>
        <span className="sv-overline">{t("browse.eyebrow")}</span>
        <h1>{type === MediaType.Movie ? t("browse.movies") : t("browse.series")}</h1>
        <p>{type === MediaType.Movie ? t("browse.moviesHelp") : t("browse.seriesHelp")}</p>
      </div>
      <Link to={searchPath} className="sv-browse-search"><Search size={18} />{t("browse.advancedSearch")}</Link>
    </header>
    {catalog.isPending ? <>
      <div className="sv-browse-spotlight animate-pulse bg-foreground/10" />
      <PosterSkeleton />
    </> : catalog.isError ? <CatalogError retry={() => void catalog.refetch()} /> : !items.length ?
      <CatalogEmpty title={t("states.emptyCatalog")} description={t("states.emptyCatalogHelp")} /> : <>
      {featured && <Spotlight item={featured} type={type} />}
      {trending.length > 1 && <PosterRow title={t("rows.trending")} items={trending} moreTo={searchPath} />}
      <section className="sv-browse-genres-section">
        <div className="sv-browse-section-heading"><h2>{t("browse.exploreGenres")}</h2></div>
        <div className="sv-browse-genre-grid">
          {genres.data?.slice(0, 6).map((genre) =>
            <Link key={genre.id} to={`${searchPath}&genreIds=${encodeURIComponent(genre.id)}`}
              className="sv-browse-genre-tile">
              <span>{genre.name}</span><ArrowRight size={18} aria-hidden="true" />
            </Link>)}
        </div>
      </section>
      {recent.length > 1 && <PosterRow title={t("rows.new")} items={recent} moreTo={searchPath} />}
      <section className="space-y-6">
        <div className="sv-browse-section-heading"><h2>{t("browse.allTitles")}</h2></div>
        <PosterGrid items={items} />
        {catalog.hasNextPage && <div className="flex justify-center pt-4"><button type="button" className="sv-pill"
          onClick={() => void catalog.fetchNextPage()} disabled={catalog.isFetchingNextPage}>
          {catalog.isFetchingNextPage ? t("states.loadingMore") : t("actions.loadMore")}
        </button></div>}
      </section>
    </>}
  </main>;
}

export function CatalogBrowsePage({ type }: { type: MediaType }) {
  const [params] = useSearchParams();
  return [...params.keys()].length ? <CatalogSearchPage fixedType={type} /> : <BrowseLanding type={type} />;
}
