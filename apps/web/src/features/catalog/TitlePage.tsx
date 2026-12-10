import { MediaType } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAuth } from "../auth/AuthProvider";
import { formatNumber } from "../../lib/formatters";
import {
  useCatalogDetail,
  useCatalogEpisodes,
  useFavorites,
  useToggleFavorite,
  useCatalogPages,
  useStreamToken,
} from "./api/hooks";
import type { CatalogDetail } from "./api/catalogApi";
import { catalogLanguage, imageUrl } from "./catalogUtils";
import { CatalogError } from "./CatalogStates";
import { PosterRow } from "./CatalogCards";

function ScreenshotGallery({ images }: { images: CatalogDetail["gallery"] }) {
  const { t } = useTranslation("catalog");
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const startX = useRef(0);
  const move = (direction: number) =>
    setIndex(
      (current) => (current + direction + images.length) % images.length,
    );
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
      if (event.key === "ArrowLeft") move(-1);
      if (event.key === "ArrowRight") move(1);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open, images.length]);
  if (!images.length) return null;
  const current = images[index % images.length]!;
  return (
    <section className="sv-title-section">
      <div className="sv-section-header">
        <h2>{t("detail.gallery")}</h2>
        <span>
          {index + 1} / {images.length}
        </span>
      </div>
      <div
        className="sv-gallery-main"
        tabIndex={0}
        aria-label={t("detail.gallery")}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            move(-1);
          }
          if (event.key === "ArrowRight") {
            event.preventDefault();
            move(1);
          }
        }}
        onTouchStart={(event) => {
          startX.current = event.touches[0]?.clientX ?? 0;
        }}
        onTouchEnd={(event) => {
          const delta =
            (event.changedTouches[0]?.clientX ?? 0) - startX.current;
          if (Math.abs(delta) > 40) move(delta < 0 ? 1 : -1);
        }}
      >
        <button
          type="button"
          className="sv-gallery-image-button"
          onClick={() => setOpen(true)}
          aria-label={t("detail.openGallery")}
        >
          <img
            src={imageUrl(current.fileId, "image")}
            alt={current.caption || t("detail.screenshot")}
            loading="lazy"
          />
        </button>
        {images.length > 1 && (
          <>
            <button
              type="button"
              className="sv-gallery-arrow previous"
              onClick={() => move(-1)}
              aria-label={t("hero.previous")}
            >
              ‹
            </button>
            <button
              type="button"
              className="sv-gallery-arrow next"
              onClick={() => move(1)}
              aria-label={t("hero.next")}
            >
              ›
            </button>
          </>
        )}
      </div>
      {current.caption && <p className="sv-muted">{current.caption}</p>}
      <div className="sv-gallery-thumbs">
        {images.map((image, position) => (
          <button
            type="button"
            key={image.id}
            className={position === index ? "active" : ""}
            onClick={() => setIndex(position)}
            aria-label={t("detail.galleryImage", { number: position + 1 })}
            aria-current={position === index ? "true" : undefined}
          >
            <img
              src={imageUrl(image.fileId, "thumbnail")}
              alt=""
              loading="lazy"
            />
          </button>
        ))}
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            className="sv-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={t("detail.gallery")}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <button
              type="button"
              className="sv-lightbox-close"
              onClick={() => setOpen(false)}
              aria-label={t("actions.close")}
            >
              ×
            </button>
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label={t("hero.previous")}
            >
              ‹
            </button>
            <motion.img
              key={current.id}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              src={imageUrl(current.fileId, "image")}
              alt={current.caption || t("detail.screenshot")}
            />
            <button
              type="button"
              onClick={() => move(1)}
              aria-label={t("hero.next")}
            >
              ›
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export function TitlePage() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation("catalog");
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const lang = catalogLanguage(i18n.language);
  const detail = useCatalogDetail(slug, lang);
  const episodes = useCatalogEpisodes(
    slug,
    lang,
    detail.data?.type === MediaType.Series,
  );
  const favorites = useFavorites(lang, Boolean(user));
  const toggle = useToggleFavorite();
  const reduce = useReducedMotion();
  const [seasonId, setSeasonId] = useState("");
  const [trailerSrc, setTrailerSrc] = useState<string | null>(null);
  const trailerToken = useStreamToken();
  const item = detail.data;
  const similar = useCatalogPages({
    lang,
    genre: item?.genres[0]?.slug,
    limit: 12,
  });
  const firstEpisode = episodes.data?.flatMap((season) => season.episodes)[0];
  const playFile =
    item?.type === MediaType.Series ? firstEpisode?.fileId : item?.fileId;
  const watchPath = `/watch/${encodeURIComponent(slug)}`;
  const selectedSeason =
    episodes.data?.find((season) => season.id === seasonId) ??
    episodes.data?.[0];
  useEffect(() => {
    if (!trailerSrc) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setTrailerSrc(null);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [trailerSrc]);
  if (detail.isPending)
    return (
      <main className="mx-auto max-w-7xl animate-pulse px-5 py-8 sm:px-8 lg:px-12">
        <div className="h-[420px] rounded-[2rem] bg-white/[0.07]" />
        <div className="mt-8 h-8 w-2/5 rounded bg-white/[0.07]" />
      </main>
    );
  if (detail.isError || !item)
    return (
      <main className="mx-auto max-w-7xl px-5 py-16">
        <CatalogError retry={() => void detail.refetch()} />
      </main>
    );
  const isFavorite =
    favorites.data?.some((favorite) => favorite.id === item.id) ?? false;
  const play = (path = watchPath) => {
    if (!user) {
      navigate("/login", { state: { from: path } });
      return;
    }
    navigate(path);
  };
  return (
    <main className="mx-auto max-w-7xl px-5 pb-16 pt-6 sm:px-8 lg:px-12">
      <div className="title-backdrop relative isolate flex min-h-[440px] items-end overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#362663] to-[#0b0a11] p-7 sm:p-12 lg:p-16">
        {(item.backdropFileId ?? item.posterFileId) && (
          <img
            src={imageUrl(
              (item.backdropFileId ?? item.posterFileId)!,
              item.backdropFileId ? "image" : "thumbnail",
            )}
            alt=""
            className="absolute inset-0 -z-20 h-full w-full object-cover opacity-65"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-r from-[#09090d] via-[#09090d]/80 to-transparent"
        />
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#c1b2ff]">
            {item.type === MediaType.Movie ? t("meta.movie") : t("meta.series")}
          </p>
          <h1 className="mt-3 text-4xl font-bold leading-[1.35] break-words sm:text-5xl">
            {item.title}
          </h1>
          {item.originalTitle && item.originalTitle !== item.title && (
            <p className="mt-2 text-sm text-zinc-200">{item.originalTitle}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-3 text-sm text-zinc-200">
            {item.year && <span>{formatNumber(item.year, lang)}</span>}
            {item.rating !== null && (
              <span>★ {formatNumber(item.rating, lang)}</span>
            )}
            {item.runtimeMinutes && (
              <span>
                {t("detail.minutes", {
                  number: formatNumber(item.runtimeMinutes, lang),
                })}
              </span>
            )}
            {item.qualityBadges?.map((badge) => (
              <span key={badge} className="sv-title-badge">
                {badge}
              </span>
            ))}
            {item.ageRating && (
              <span className="sv-title-badge">{item.ageRating}</span>
            )}
            {item.genres.map((genre) => (
              <Link
                key={genre.id}
                to={`/search?genreIds=${encodeURIComponent(genre.id)}`}
                className="rounded-full bg-white/10 px-3 py-0.5 hover:bg-white/20"
              >
                {genre.name}
              </Link>
            ))}
          </div>
          <p className="mt-5 max-w-xl whitespace-pre-line text-zinc-200 leading-[1.7]">
            {item.description}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => play()}
              disabled={!playFile}
              className="rounded-full bg-[#6d4aff] px-6 py-3 font-semibold hover:bg-[#8062ff] disabled:opacity-50"
            >
              ▶ {t("actions.play")}
            </button>
            {(item.trailerUrl || item.trailerFileId) && (
              <button
                type="button"
                className="sv-pill sv-trailer-button"
                onClick={() => {
                  if (item.trailerUrl) setTrailerSrc(item.trailerUrl);
                  else if (item.trailerFileId)
                    trailerToken.mutate(item.trailerFileId, {
                      onSuccess: (result) => setTrailerSrc(result.url),
                    });
                }}
                disabled={trailerToken.isPending}
              >
                {t("detail.trailer")}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  navigate("/login", { state: { from: location.pathname } });
                  return;
                }
                toggle.mutate(item.id);
              }}
              disabled={toggle.isPending}
              className="rounded-full border border-white/25 bg-white/10 px-6 py-3 font-semibold backdrop-blur hover:bg-white/20"
            >
              {isFavorite ? t("actions.removeList") : t("actions.addList")}
            </button>
          </div>
        </div>
      </div>
      {item.people.length > 0 && (
        <section className="sv-title-section">
          <h2>{t("detail.castCrew")}</h2>
          <div className="sv-people-row">
            {item.people.map((credit) => (
              <div
                key={`${credit.person.id}-${credit.role}`}
                className="sv-person-card"
              >
                {credit.person.photoFileId ? (
                  <img
                    src={imageUrl(credit.person.photoFileId, "thumbnail")}
                    alt=""
                    loading="lazy"
                  />
                ) : (
                  <span aria-hidden="true">◉</span>
                )}
                <strong>{credit.person.name}</strong>
                <small>
                  {credit.characterName ||
                    t(
                      `detail.roles.${credit.role as "actor" | "director" | "writer"}`,
                    )}
                </small>
              </div>
            ))}
          </div>
        </section>
      )}
      <ScreenshotGallery
        images={item.gallery.filter(
          (image) => image.kind === "screenshot" || image.kind === "backdrop",
        )}
      />
      {item.type === MediaType.Series && (
        <section className="mt-12">
          <h2 className="text-2xl font-semibold">{t("detail.episodes")}</h2>
          {episodes.isPending ? (
            <div className="mt-6 h-24 animate-pulse rounded-2xl bg-white/[0.06]" />
          ) : episodes.isError ? (
            <CatalogError retry={() => void episodes.refetch()} />
          ) : episodes.data?.length ? (
            <div className="mt-6 space-y-8">
              <label className="sv-season-select">
                {t("detail.chooseSeason")}
                <select
                  value={selectedSeason?.id ?? ""}
                  onChange={(event) => setSeasonId(event.target.value)}
                >
                  {episodes.data.map((season) => (
                    <option key={season.id} value={season.id}>
                      {t("detail.season", {
                        number: formatNumber(season.number, lang),
                      })}
                    </option>
                  ))}
                </select>
              </label>
              {[selectedSeason]
                .filter((season) => season !== undefined)
                .map((season) => (
                  <div key={season.id}>
                    <h3 className="mb-4 text-lg font-semibold text-[#c7baff]">
                      {t("detail.season", {
                        number: formatNumber(season.number, lang),
                      })}
                    </h3>
                    <div className="space-y-3">
                      {season.episodes.map((episode) => (
                        <button
                          key={episode.id}
                          type="button"
                          onClick={() => {
                            play(
                              `/watch/${encodeURIComponent(slug)}?episode=${encodeURIComponent(episode.id)}`,
                            );
                          }}
                          className="flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-left transition hover:border-[#6d4aff]/60 hover:bg-white/[0.08]"
                        >
                          {episode.gallery?.[0] ? (
                            <img
                              src={imageUrl(
                                episode.gallery[0].fileId,
                                "thumbnail",
                              )}
                              alt=""
                              loading="lazy"
                              className="sv-episode-still"
                            />
                          ) : (
                            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#6d4aff]/20 text-[#c4b5ff]">
                              ▶
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold break-words">
                              {formatNumber(episode.number, lang)}.{" "}
                              {episode.title}
                            </span>
                            {episode.description && (
                              <span className="mt-1 block line-clamp-2 text-sm text-zinc-400">
                                {episode.description}
                              </span>
                            )}
                          </span>
                          {episode.durationSec && (
                            <span className="shrink-0 text-xs text-zinc-400">
                              {t("detail.minutes", {
                                number: formatNumber(
                                  Math.ceil(episode.durationSec / 60),
                                  lang,
                                ),
                              })}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          ) : (
            <p className="mt-5 text-zinc-400">{t("detail.noEpisodes")}</p>
          )}
        </section>
      )}
      {similar.data?.pages[0]?.items && (
        <div className="sv-title-section">
          <PosterRow
            title={t("detail.moreLikeThis")}
            items={similar.data.pages[0].items.filter(
              (candidate) => candidate.id !== item.id,
            )}
            moreTo={
              item.genres[0]
                ? `/search?genreIds=${encodeURIComponent(item.genres[0].id)}`
                : "/movies"
            }
          />
        </div>
      )}
      <AnimatePresence>
        {trailerSrc && (
          <motion.div
            className="sv-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={t("detail.trailer")}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setTrailerSrc(null);
            }}
          >
            <button
              type="button"
              className="sv-lightbox-close"
              onClick={() => setTrailerSrc(null)}
              aria-label={t("actions.close")}
            >
              ×
            </button>
            <video
              src={trailerSrc}
              controls
              autoPlay
              playsInline
              className="sv-trailer-video"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
