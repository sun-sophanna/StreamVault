import { Link, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { MediaType } from "@streamvault/shared";
import { formatNumber } from "../../lib/formatters";
import type { SupportedLanguage } from "../../i18n";
import type { CatalogMedia, ContinueItem } from "./api/catalogApi";
import { imageUrl, progressPercent } from "./catalogUtils";
import { catalogLanguage } from "./catalogUtils";
import { useCatalogDetail, useToggleFavorite } from "./api/hooks";
import { useAuth } from "../auth/AuthProvider";

export function PosterImage({
  fileId,
  alt,
  className,
}: {
  fileId: string | null;
  alt: string;
  className?: string;
}) {
  const { t } = useTranslation("catalog");
  const [loaded, setLoaded] = useState(false);
  return fileId ? (
    <img
      loading="lazy"
      decoding="async"
      src={imageUrl(fileId, "thumbnail")}
      onLoad={() => setLoaded(true)}
      onError={(event) => {
        const fallback = imageUrl(fileId, "image");
        if (event.currentTarget.src !== fallback)
          event.currentTarget.src = fallback;
        else event.currentTarget.hidden = true;
      }}
      alt={alt}
      className={`${className ?? "h-full w-full object-cover"} sv-poster-image ${loaded ? "sv-image-loaded" : ""}`}
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#30245d] via-[#191529] to-[#0b0a11] text-center text-sm text-[#b8a7ff]">
      {t("poster.fallback")}
    </div>
  );
}

export function PosterCard({
  item,
  progress,
  index = 0,
  fluid = false,
}: {
  item: CatalogMedia;
  progress?: ContinueItem;
  index?: number;
  fluid?: boolean;
}) {
  const { t, i18n } = useTranslation("catalog");
  const lang: SupportedLanguage = i18n.language.startsWith("en") ? "en" : "km";
  const percent = progress
    ? progressPercent(progress.positionSec, progress.durationSec)
    : 0;
  const [hovered, setHovered] = useState(false);
  const [preview, setPreview] = useState(false);
  const [slide, setSlide] = useState(0);
  const detail = useCatalogDetail(
    preview ? item.slug : "",
    catalogLanguage(i18n.language),
  );
  const { user } = useAuth();
  const navigate = useNavigate();
  const favorite = useToggleFavorite();
  const reduce = useReducedMotion();
  const screenshots =
    detail.data?.gallery.filter(
      (image) => image.kind === "screenshot" || image.kind === "backdrop",
    ) ?? [];
  useEffect(() => {
    if (!hovered) return;
    if (reduce) {
      setPreview(true);
      return;
    }
    const timer = window.setTimeout(() => setPreview(true), 250);
    return () => window.clearTimeout(timer);
  }, [hovered, reduce]);
  useEffect(() => {
    if (!preview || screenshots.length < 2 || reduce) return;
    const timer = window.setInterval(
      () => setSlide((value) => (value + 1) % screenshots.length),
      2600,
    );
    return () => window.clearInterval(timer);
  }, [preview, screenshots.length, reduce]);
  const path = progress
    ? `/watch/${encodeURIComponent(item.slug)}${progress.episodeId ? `?episode=${encodeURIComponent(progress.episodeId)}` : ""}`
    : `/title/${encodeURIComponent(item.slug)}`;
  return (
    <motion.article
      className={`sv-poster-card group relative snap-start ${fluid ? "w-full min-w-0" : "w-36 shrink-0 sm:w-44 lg:w-48"}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setPreview(false);
        setSlide(0);
      }}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={() => {
        setHovered(false);
        setPreview(false);
      }}
      initial={reduce ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      whileHover={reduce ? undefined : { y: -5, scale: 1.025 }}
      transition={{
        duration: 0.25,
        delay: reduce ? 0 : Math.min(index % 6, 5) * 0.045,
      }}
    >
      <Link to={path} aria-label={item.title} className="block">
        <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-[#1a1724] shadow-lg shadow-black/20 transition duration-300 group-hover:-translate-y-2 group-hover:border-[#6d4aff]/70 group-hover:shadow-[0_18px_36px_rgba(45,30,100,.45)] group-focus-visible:-translate-y-2">
          <PosterImage
            fileId={item.posterFileId}
            alt={item.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]"
          />
          {preview && screenshots.length > 0 && (
            <img
              src={imageUrl(
                screenshots[slide % screenshots.length]!.fileId,
                "image",
              )}
              alt=""
              className="sv-card-preview-image"
            />
          )}
          {preview && item.trailerUrl && (
            <video
              src={item.trailerUrl}
              muted
              autoPlay
              loop
              playsInline
              preload="none"
              aria-hidden="true"
              className="sv-card-preview-image"
            />
          )}
          {progress && (
            <div className="absolute inset-x-0 bottom-0 bg-black/60 px-2 pb-2 pt-4">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/30">
                <div
                  className="h-full rounded-full bg-[#6d4aff]"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <span className="sr-only">
                {t("progress.percent", {
                  percent: formatNumber(Math.round(percent), lang),
                })}
              </span>
            </div>
          )}
        </div>
        <h3 className="mt-3 line-clamp-2 min-h-[2.8em] text-sm font-semibold leading-[1.6] break-words text-foreground group-hover:text-[var(--sv-accent-ink)]">
          {item.title}
        </h3>
        <p className="mt-0.5 text-xs text-muted">
          {item.year ? formatNumber(item.year, lang) : t("meta.yearUnknown")} ·{" "}
          {item.type === MediaType.Movie ? t("meta.movie") : t("meta.series")}
        </p>
      </Link>
      {preview && (
        <div className="sv-card-preview-details">
          <div className="sv-card-meta">
            {item.rating != null && (
              <span>★ {formatNumber(item.rating, lang)}</span>
            )}
            {item.year && <span>{formatNumber(item.year, lang)}</span>}
            {item.qualityBadges?.[0] && <span>{item.qualityBadges[0]}</span>}
            {item.ageRating && <span>{item.ageRating}</span>}
          </div>
          <p>
            {detail.data?.genres
              .slice(0, 2)
              .map((genre) => genre.name)
              .join(" · ")}
          </p>
          <div className="sv-card-quick">
            <Link
              to={`/watch/${encodeURIComponent(item.slug)}`}
              aria-label={t("actions.play")}
            >
              ▶
            </Link>
            <button
              type="button"
              aria-label={t("actions.addList")}
              disabled={favorite.isPending}
              onClick={() => {
                if (user) favorite.mutate(item.id);
                else navigate("/login", { state: { from: path } });
              }}
            >
              ＋
            </button>
          </div>
        </div>
      )}
    </motion.article>
  );
}

export function PosterRow({
  title,
  items,
  progress,
  moreTo,
}: {
  title: string;
  items: CatalogMedia[];
  progress?: ContinueItem[];
  moreTo?: string;
}) {
  const { t } = useTranslation("catalog");
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; scroll: number; moved: boolean } | null>(
    null,
  );
  const reduce = useReducedMotion();
  if (!items.length) return null;
  return (
    <motion.section
      className="space-y-5"
      initial={reduce ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35 }}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
          {title}
        </h2>
        {moreTo && (
          <Link
            to={moreTo}
            className="shrink-0 text-sm font-semibold text-[#b4a3ff] hover:text-white"
          >
            {t("actions.seeAll")}
          </Link>
        )}
        <div className="sv-row-arrows">
          <button
            type="button"
            onClick={() =>
              rail.current?.scrollBy({
                left: -600,
                behavior: reduce ? "instant" : "smooth",
              })
            }
            aria-label={t("rows.scrollBack")}
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() =>
              rail.current?.scrollBy({
                left: 600,
                behavior: reduce ? "instant" : "smooth",
              })
            }
            aria-label={t("rows.scrollForward")}
          >
            ›
          </button>
        </div>
      </div>
      <div
        ref={rail}
        className="sv-poster-rail -mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-6 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0"
        onPointerDown={(event) => {
          if (event.pointerType === "mouse")
            drag.current = {
              x: event.clientX,
              scroll: event.currentTarget.scrollLeft,
              moved: false,
            };
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          const distance = event.clientX - drag.current.x;
          if (Math.abs(distance) > 6) {
            drag.current.moved = true;
            event.currentTarget.scrollLeft = drag.current.scroll - distance;
          }
        }}
        onPointerUp={() => {
          window.setTimeout(() => {
            drag.current = null;
          }, 0);
        }}
        onClickCapture={(event) => {
          if (drag.current?.moved) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        {items.map((item, index) => (
          <PosterCard
            key={item.id}
            item={item}
            index={index}
            progress={progress?.find((row) => row.id === item.id)}
          />
        ))}
      </div>
    </motion.section>
  );
}

export function PosterGrid({ items }: { items: CatalogMedia[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-5 xl:grid-cols-6">
      {items.map((item, index) => (
        <div key={item.id} className="min-w-0">
          <PosterCard item={item} index={index} fluid />
        </div>
      ))}
    </div>
  );
}

export function PosterSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-5 xl:grid-cols-6"
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="animate-pulse">
          <div className="aspect-[2/3] rounded-2xl bg-white/[0.07]" />
          <div className="mt-3 h-4 w-4/5 rounded bg-white/[0.07]" />
          <div className="mt-2 h-3 w-2/5 rounded bg-white/[0.05]" />
        </div>
      ))}
    </div>
  );
}
