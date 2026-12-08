import { Link } from "react-router-dom";
import { MediaType, UserRole } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../../lib/formatters";
import type { SupportedLanguage } from "../../i18n";
import { useAuth } from "../auth/AuthProvider";
import { useCatalogGenres, useCatalogHome, useCatalogPages } from "./api/hooks";
import type { CatalogMedia, CatalogGenre } from "./api/catalogApi";
import { catalogLanguage, imageUrl } from "./catalogUtils";
import { CatalogEmpty, CatalogError } from "./CatalogStates";
import { PosterRow, PosterSkeleton } from "./CatalogCards";

function HeroBanner({ item }: { item: CatalogMedia }) {
  const { t, i18n } = useTranslation("catalog");
  const lang: SupportedLanguage = i18n.language.startsWith("en") ? "en" : "km";
  const image = item.backdropFileId ?? item.posterFileId;
  return (
    <section className="relative isolate min-h-[470px] overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#392965] via-[#171322] to-[#09090d] shadow-[0_22px_70px_rgba(0,0,0,.35)] sm:min-h-[520px]">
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
          {t("hero.featured")}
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
            to={`/title/${encodeURIComponent(item.slug)}?play=1`}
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
}: {
  genre: CatalogGenre;
  lang: ReturnType<typeof catalogLanguage>;
}) {
  const media = useCatalogPages({ lang, genre: genre.slug, limit: 12 });
  if (media.isPending || media.isError) return null;
  const items = media.data.pages.flatMap((page) => page.items);
  return (
    <PosterRow
      title={genre.name}
      items={items}
      moreTo={`/search?genre=${encodeURIComponent(genre.slug)}`}
    />
  );
}

export function CatalogHomePage() {
  const { t, i18n } = useTranslation("catalog");
  const { user } = useAuth();
  const lang = catalogLanguage(i18n.language);
  const home = useCatalogHome(lang, user?.id ?? null);
  const genres = useCatalogGenres(lang);
  const hero = home.data?.trending[0] ?? home.data?.new[0];
  const canManage =
    user?.role === UserRole.Admin || user?.role === UserRole.Editor;
  return (
    <main className="mx-auto max-w-7xl space-y-12 px-5 py-6 sm:px-8 sm:py-8 lg:space-y-16 lg:px-12">
      {home.isPending ? (
        <div className="h-[470px] animate-pulse rounded-[2rem] bg-white/[0.06] sm:h-[520px]" />
      ) : home.isError ? (
        <CatalogError retry={() => void home.refetch()} />
      ) : hero ? (
        <HeroBanner item={hero} />
      ) : (
        <CatalogEmpty
          title={t("states.emptyCatalog")}
          description={t("states.emptyCatalogHelp")}
        />
      )}
      {home.isPending ? (
        <PosterSkeleton />
      ) : (
        home.data && (
          <div className="space-y-10 lg:space-y-14">
            {home.data.continueWatching.length > 0 && (
              <PosterRow
                title={t("rows.continueWatching")}
                items={home.data.continueWatching}
                progress={home.data.continueWatching}
              />
            )}
            <PosterRow
              title={t("rows.trending")}
              items={home.data.trending}
              moreTo="/search"
            />
            <PosterRow
              title={t("rows.new")}
              items={home.data.new}
              moreTo="/search"
            />
            {genres.data?.slice(0, 5).map((genre) => (
              <GenreRow key={genre.id} genre={genre} lang={lang} />
            ))}
          </div>
        )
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
