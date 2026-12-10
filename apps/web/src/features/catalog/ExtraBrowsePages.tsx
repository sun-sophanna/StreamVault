import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  useCatalogCollectionBySlug,
  useCatalogGenreTree,
  useCatalogSearch,
} from "./api/hooks";
import { catalogLanguage } from "./catalogUtils";
import { PosterGrid, PosterSkeleton } from "./CatalogCards";
import { CatalogEmpty, CatalogError } from "./CatalogStates";

export function GenrePage() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation("catalog");
  const lang = catalogLanguage(i18n.language);
  const [params, setParams] = useSearchParams();
  const tree = useCatalogGenreTree(lang);
  const genre = tree.data?.find((item) => item.slug === slug);
  const selected = genre?.subgenres.find(
    (item) => item.id === params.get("subgenre"),
  );
  const pages = useCatalogSearch({
    lang,
    genreIds: selected ? [] : genre ? [genre.id] : [],
    subgenreIds: selected ? [selected.id] : [],
    limit: 24,
  });
  const more = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const node = more.current;
    if (!node || !pages.hasNextPage || pages.isFetchingNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void pages.fetchNextPage();
      },
      { rootMargin: "300px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [pages.hasNextPage, pages.isFetchingNextPage, pages.fetchNextPage]);
  const items = pages.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <main className="sv-page sv-browse-page">
      <div className="sv-page-intro">
        <Link to="/search" className="sv-overline">
          {t("search.eyebrow")}
        </Link>
        <h1>{selected?.name ?? genre?.name ?? t("filters.genre")}</h1>
        <p>
          {t("search.resultCount", {
            formatted: new Intl.NumberFormat(
              lang === "km" ? "km-KH" : "en-US",
            ).format(genre?.count ?? 0),
          })}
        </p>
      </div>
      {genre && (
        <nav className="sv-subgenre-tabs" aria-label={t("filters.genre")}>
          <button
            type="button"
            className={!selected ? "active" : ""}
            onClick={() => setParams({})}
          >
            {t("filters.allGenres")}
          </button>
          {genre.subgenres.map((sub) => (
            <button
              key={sub.id}
              type="button"
              className={selected?.id === sub.id ? "active" : ""}
              onClick={() => setParams({ subgenre: sub.id })}
            >
              {sub.name}
            </button>
          ))}
        </nav>
      )}
      {tree.isPending || pages.isPending ? (
        <PosterSkeleton count={12} />
      ) : tree.isError || pages.isError ? (
        <CatalogError
          retry={() => {
            void tree.refetch();
            void pages.refetch();
          }}
        />
      ) : !genre || !items.length ? (
        <CatalogEmpty
          title={t("states.noMatches")}
          description={t("states.tryFilters")}
        />
      ) : (
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <PosterGrid items={items} />
          <div ref={more} className="sv-load-more">
            {pages.hasNextPage && (
              <button
                type="button"
                className="sv-pill"
                onClick={() => void pages.fetchNextPage()}
              >
                {t("actions.loadMore")}
              </button>
            )}
          </div>
        </motion.div>
      )}
    </main>
  );
}

export function CollectionPage() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation("catalog");
  const collection = useCatalogCollectionBySlug(
    slug,
    catalogLanguage(i18n.language),
  );
  return (
    <main className="sv-page sv-browse-page">
      {collection.isPending ? (
        <PosterSkeleton count={12} />
      ) : collection.isError ? (
        <CatalogError retry={() => void collection.refetch()} />
      ) : (
        <>
          <header className="sv-page-intro">
            <span className="sv-overline">{t("rows.collection")}</span>
            <h1>{collection.data?.title}</h1>
            <p>{collection.data?.description}</p>
          </header>
          {collection.data?.media.length ? (
            <PosterGrid items={collection.data.media} />
          ) : (
            <CatalogEmpty title={t("states.noMatches")} />
          )}
        </>
      )}
    </main>
  );
}
