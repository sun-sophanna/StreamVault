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
import { useCallback, useEffect, useRef, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import Fade from "embla-carousel-fade";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { useCatalogDetail } from "./api/hooks";

function HeroBanner({ item, title }: { item: CatalogMedia; title?: string }) {
  const { t, i18n } = useTranslation("catalog");
  const lang: SupportedLanguage = i18n.language.startsWith("en") ? "en" : "km";
  const image = item.backdropFileId ?? item.posterFileId;
  const detail = useCatalogDetail(item.slug, catalogLanguage(i18n.language));
  const logo = detail.data?.gallery.find((entry) => entry.kind === "logo");
  const reduce = useReducedMotion();
  const target = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target,
    offset: ["start end", "end start"],
  });
  const offset = useTransform(scrollYProgress, [0, 1], [-28, 28]);
  return (
    <section
      ref={target}
      className="hero-banner relative isolate h-[420px] overflow-hidden rounded-[1.75rem] border border-white/10 bg-gradient-to-br from-[#392965] via-[#171322] to-[#09090d] shadow-[0_28px_90px_rgba(0,0,0,.36)] sm:h-[430px]"
      aria-roledescription={t("hero.carousel")}
    >
      {image && (
        <motion.img
          src={imageUrl(image, item.backdropFileId ? "image" : "thumbnail")}
          alt=""
          style={{ y: reduce ? 0 : offset }}
          className="absolute inset-0 -z-20 h-[112%] w-full object-cover opacity-85"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-r from-[#09090d]/95 via-[#09090d]/65 to-transparent"
      />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-[#09090d]/85 via-transparent to-[#09090d]/10" />
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex h-full max-w-3xl flex-col justify-end p-7 pb-9 sm:p-10 sm:pb-9 lg:p-10"
      >
        <span className="mb-2 max-w-full truncate self-start rounded-full border border-white/25 bg-black/30 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#d1c7ff] backdrop-blur">
          {title || t("hero.featured")}
        </span>
        <div className="flex h-28 shrink-0 items-end sm:h-32">
          {logo ? (
            <img
              src={imageUrl(logo.fileId, "image")}
              alt={item.title}
              className="max-h-full max-w-[min(80vw,28rem)] object-contain object-left"
            />
          ) : (
            <h1
              lang={lang}
              className={`line-clamp-2 max-w-2xl break-words font-bold tracking-tight ${lang === "km" ? "text-[clamp(1.7rem,3vw,2.5rem)] leading-[1.6]" : "text-[clamp(2rem,4vw,3.5rem)] leading-[1.12]"}`}
            >
              {item.title}
            </h1>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-zinc-200">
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
        {detail.data?.genres.length ? (
          <div className="mt-2 hidden flex-wrap gap-2 sm:flex">
            {detail.data.genres.slice(0, 3).map((genre) => (
              <Link
                key={genre.id}
                to={`/genre/${encodeURIComponent(genre.slug)}`}
                className="rounded-full border border-white/20 bg-black/30 px-3 py-1 text-xs text-white backdrop-blur"
              >
                {genre.name}
              </Link>
            ))}
          </div>
        ) : null}
        <p className="mt-2 hidden max-w-xl text-sm leading-[1.7] text-zinc-200 sm:line-clamp-2 sm:text-base">
          {item.description}
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link
            to={`/watch/${encodeURIComponent(item.slug)}`}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#6d4aff] px-7 py-3 font-semibold text-white shadow-lg shadow-[#6d4aff]/25 transition hover:-translate-y-0.5 hover:bg-[#8062ff]"
          >
            <span aria-hidden="true">▶</span>
            {t("actions.play")}
          </Link>
          <Link
            to={`/title/${encodeURIComponent(item.slug)}`}
            className="inline-flex min-h-12 items-center rounded-xl border border-white/30 bg-white/10 px-7 py-3 font-semibold text-white backdrop-blur transition hover:bg-white/20"
          >
            {t("actions.moreInfo")}
          </Link>
        </div>
      </motion.div>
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
  if (media.isPending) return <section className="space-y-5"><h2 className="text-2xl font-semibold">{title || genre.name}</h2><PosterSkeleton /></section>;
  if (media.isError) return null;
  const items = media.data.pages.flatMap((page) => page.items);
  return (
    <PosterRow
      title={title || genre.name}
      items={items}
      moreTo={`/genre/${encodeURIComponent(genre.slug)}`}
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
  if (media.isPending) return <section className="space-y-5"><h2 className="text-2xl font-semibold">{title}</h2><PosterSkeleton /></section>;
  if (media.isError) return null;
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
  if (collection.isPending) return <section className="space-y-5"><h2 className="text-2xl font-semibold">{title}</h2><PosterSkeleton /></section>;
  if (!collection.data?.media.length) return null;
  return (
    <PosterRow
      title={title || collection.data.title}
      items={collection.data.media}
      moreTo={`/collection/${encodeURIComponent(slug)}`}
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
  const reduce = useReducedMotion();
  const [viewport, carousel] = useEmblaCarousel({ loop: items.length > 1, watchDrag: !reduce }, [
    Fade(),
    Autoplay({ delay: 8000, stopOnMouseEnter: true, stopOnFocusIn: true, playOnInit: !reduce && items.length > 1 }),
  ]);
  const [index, setIndex] = useState(0);
  const updateIndex = useCallback(() => setIndex(carousel?.selectedScrollSnap() ?? 0), [carousel]);
  useEffect(() => {
    if (!carousel) return;
    updateIndex();
    carousel.on("select", updateIndex);
    return () => { carousel.off("select", updateIndex); };
  }, [carousel, updateIndex]);
  if (!items.length) return null;
  return (
    <div className="relative">
      <div ref={viewport} className="overflow-hidden rounded-[2rem]">
        <div className="flex touch-pan-y">
          {items.map((item) => (
            <div key={item.id} className="min-w-0 flex-[0_0_100%]" aria-hidden={items[index]?.id !== item.id} inert={items[index]?.id !== item.id}>
              <HeroBanner item={item} title={title} />
            </div>
          ))}
        </div>
      </div>
      {items.length > 1 && (
        <div className="absolute bottom-5 right-5 z-10 flex items-center gap-2">
          <div className="flex gap-1.5" aria-label={t("hero.slides")}>
            {items.map((slide, position) => (
              <button
                key={slide.id}
                type="button"
                className="sv-hero-dot"
                onClick={() => {
                  carousel?.scrollTo(position);
                }}
                aria-label={t("hero.slide", { number: position + 1 })}
                aria-current={position === index ? "true" : undefined}
              >
                <span style={{ width: position === index ? "100%" : "0%" }} />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              carousel?.scrollPrev();
            }}
            aria-label={t("hero.previous")}
            className="grid size-9 place-items-center rounded-full bg-black/60 text-white"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => {
              carousel?.scrollNext();
            }}
            aria-label={t("hero.next")}
            className="grid size-9 place-items-center rounded-full bg-black/60 text-white"
          >
            <ChevronRight size={18} />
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
    <main className="sv-public-home mx-auto max-w-[96rem] space-y-10 px-4 py-5 sm:space-y-12 sm:px-8 sm:py-7 lg:space-y-14 lg:px-12">
      {home.isPending ? (
        <>
          <div className="h-[420px] animate-pulse rounded-[1.75rem] bg-foreground/10 sm:h-[430px]" />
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
