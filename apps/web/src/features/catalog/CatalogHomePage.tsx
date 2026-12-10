import { Link } from "react-router-dom";
import { MediaType, UserRole } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../../lib/formatters";
import type { SupportedLanguage } from "../../i18n";
import { useAuth } from "../auth/AuthProvider";
import {
  useCatalogCollection,
  useCatalogCollectionBySlug,
  useCatalogGenres,
  useCatalogHome,
  useCatalogPages,
} from "./api/hooks";
import type { CatalogMedia, CatalogGenre } from "./api/catalogApi";
import { catalogLanguage, imageUrl } from "./catalogUtils";
import { CatalogEmpty, CatalogError } from "./CatalogStates";
import { PosterRow, PosterSkeleton } from "./CatalogCards";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { useEffect, useState } from "react";

function HeroBanner({ item, title }: { item: CatalogMedia; title?: string }) {
  const { t, i18n } = useTranslation("catalog");
  const lang: SupportedLanguage = i18n.language.startsWith("en") ? "en" : "km";
  const image = item.backdropFileId ?? item.posterFileId;
  return (
    <section className="hero-banner relative isolate min-h-[470px] overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#392965] via-[#171322] to-[#09090d] shadow-[0_22px_70px_rgba(0,0,0,.35)] sm:min-h-[520px]">
      {image && (
        <img
          src={imageUrl(image, item.backdropFileId ? "image" : "thumbnail")}
          alt=""
          className="absolute inset-0 -z-20 h-full w-full object-cover opacity-70"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-r from-[#09090d] via-[#09090d]/85 to-[#09090d]/20"
      />
      <div className="flex min-h-[470px] max-w-2xl flex-col justify-end p-7 pb-10 sm:min-h-[520px] sm:p-12 lg:p-16">
        <span className="mb-4 w-fit rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-[#d1c7ff] backdrop-blur">
          {title || t("hero.featured")}
        </span>
        <h1 className="max-w-xl text-4xl font-bold leading-[1.35] tracking-tight break-words sm:text-5xl lg:text-6xl">
          {item.title}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-zinc-200">
          {item.year && <span>{formatNumber(item.year, lang)}</span>}
          <span>
            {item.type === MediaType.Movie ? t("meta.movie") : t("meta.series")}
          </span>
          {item.rating !== null && (
            <span className="text-[#c3b5ff]">
              ★ {formatNumber(item.rating, lang)}
            </span>
          )}
        </div>
        <p className="mt-5 line-clamp-3 max-w-lg text-sm leading-relaxed text-zinc-200 sm:text-base">
          {item.description}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to={`/watch/${encodeURIComponent(item.slug)}`}
            className="inline-flex items-center gap-2 rounded-full bg-[#6d4aff] px-6 py-3 font-semibold text-white shadow-lg shadow-[#6d4aff]/25 transition hover:-translate-y-0.5 hover:bg-[#8062ff]"
          >
            <span aria-hidden="true">▶</span>
            {t("actions.play")}
          </Link>
          <Link
            to={`/title/${encodeURIComponent(item.slug)}`}
            className="rounded-full border border-white/25 bg-white/10 px-6 py-3 font-semibold text-white backdrop-blur transition hover:bg-white/20"
          >
            {t("actions.moreInfo")}
          </Link>
        </div>
      </div>
    </section>
  );
}

function GenreRow({
  genre,
  lang,
  title,
}: {
  genre: CatalogGenre;
  lang: ReturnType<typeof catalogLanguage>;
  title?: string;
}) {
  const media = useCatalogPages({ lang, genre: genre.slug, limit: 12 });
  if (media.isPending || media.isError) return null;
  const items = media.data.pages.flatMap((page) => page.items);
  return (
    <PosterRow
      title={title || genre.name}
      items={items}
      moreTo={`/search?genre=${encodeURIComponent(genre.slug)}`}
    />
  );
}

function CollectionRow({
  ids,
  title,
  lang,
}: {
  ids: string[];
  title: string;
  lang: ReturnType<typeof catalogLanguage>;
}) {
  const media = useCatalogCollection(ids, lang);
  if (media.isPending || media.isError) return null;
  return media.data.length ? (
    <PosterRow title={title} items={media.data} />
  ) : null;
}

function CuratedCollectionRow({
  slug,
  title,
  lang,
}: {
  slug: string;
  title: string;
  lang: ReturnType<typeof catalogLanguage>;
}) {
  const collection = useCatalogCollectionBySlug(slug, lang);
  if (!collection.data?.media.length) return null;
  return (
    <PosterRow
      title={title || collection.data.title}
      items={collection.data.media}
    />
  );
}

function HeroCarousel({
  items,
  title,
}: {
  items: CatalogMedia[];
  title?: string;
}) {
  const { t } = useTranslation("catalog");
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const timer = window.setInterval(
      () => setIndex((current) => (current + 1) % items.length),
      8000,
    );
    return () => window.clearInterval(timer);
  }, [items.length]);
  if (!items.length) return null;
  return (
    <div className="relative">
      <HeroBanner item={items[index % items.length]!} title={title} />
      {items.length > 1 && (
        <div className="absolute bottom-5 right-5 z-10 flex gap-2">
          <button
            type="button"
            onClick={() =>
              setIndex((current) => (current - 1 + items.length) % items.length)
            }
            aria-label={t("hero.previous")}
            className="grid size-9 place-items-center rounded-full bg-black/60 text-white"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => setIndex((current) => (current + 1) % items.length)}
            aria-label={t("hero.next")}
            className="grid size-9 place-items-center rounded-full bg-black/60 text-white"
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}

export function CatalogHomePage() {
  const { t, i18n } = useTranslation("catalog");
  const settings = useSiteSettings();
  const language = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  const { user } = useAuth();
  const lang = catalogLanguage(i18n.language);
  const home = useCatalogHome(lang, user?.id ?? null);
  const genres = useCatalogGenres(lang);
  const hero =
    home.data?.featured[0] ?? home.data?.trending[0] ?? home.data?.new[0];
  const heroItems = [
    ...(home.data?.featured ?? []),
    ...(home.data?.trending ?? []),
    ...(home.data?.new ?? []),
  ]
    .filter(
      (item, index, items) =>
        items.findIndex((candidate) => candidate.id === item.id) === index,
    )
    .slice(0, 5);
  const canManage =
    user?.role === UserRole.Admin || user?.role === UserRole.Editor;
  return (
    <main className="mx-auto max-w-7xl space-y-12 px-5 py-6 sm:px-8 sm:py-8 lg:space-y-16 lg:px-12">
      {home.isPending ? (
        <>
          <div className="h-[470px] animate-pulse rounded-[2rem] bg-white/[0.06] sm:h-[520px]" />
          <PosterSkeleton />
        </>
      ) : home.isError ? (
        <CatalogError retry={() => void home.refetch()} />
      ) : !hero ? (
        <CatalogEmpty
          title={t("states.emptyCatalog")}
          description={t("states.emptyCatalogHelp")}
        />
      ) : (
        settings.home.sections
          .filter((section) => section.enabled)
          .map((section) => {
            const title =
              section.title[language] ||
              (section.type === "continue"
                ? t("rows.continueWatching")
                : section.type === "trending"
                  ? t("rows.trending")
                  : section.type === "new"
                    ? t("rows.new")
                    : "");
            if (section.type === "hero")
              return (
                <HeroCarousel
                  key={section.id}
                  items={heroItems}
                  title={title}
                />
              );
            if (section.type === "continue")
              return home.data!.continueWatching.length ? (
                <PosterRow
                  key={section.id}
                  title={title}
                  items={home.data!.continueWatching}
                  progress={home.data!.continueWatching}
                />
              ) : null;
            if (section.type === "trending")
              return (
                <PosterRow
                  key={section.id}
                  title={title}
                  items={home.data!.trending}
                  moreTo="/search"
                />
              );
            if (section.type === "new")
              return (
                <PosterRow
                  key={section.id}
                  title={title}
                  items={home.data!.new}
                  moreTo="/search"
                />
              );
            if (section.type === "genre")
              return (
                <div key={section.id} className="space-y-10">
                  {(section.genreSlug
                    ? genres.data?.filter(
                        (genre) => genre.slug === section.genreSlug,
                      )
                    : genres.data?.slice(0, 5)
                  )?.map((genre) => (
                    <GenreRow
                      key={genre.id}
                      genre={genre}
                      lang={lang}
                      title={section.genreSlug ? title : undefined}
                    />
                  ))}
                </div>
              );
            return section.collectionSlug ? (
              <CuratedCollectionRow
                key={section.id}
                slug={section.collectionSlug}
                title={title}
                lang={lang}
              />
            ) : section.mediaIds?.length ? (
              <CollectionRow
                key={section.id}
                ids={section.mediaIds}
                title={title || t("rows.collection")}
                lang={lang}
              />
            ) : null;
          })
      )}
      {!hero && !home.isPending && canManage && (
        <Link
          to="/admin/media"
          className="inline-flex rounded-full border border-[#6d4aff]/40 px-5 py-2.5 text-sm font-semibold text-[#c3b5ff] hover:bg-[#6d4aff]/10"
        >
          {t("actions.addMedia")}
        </Link>
      )}
    </main>
  );
}
