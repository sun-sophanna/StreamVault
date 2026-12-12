import { Link, useNavigate } from "react-router-dom";
import { useCallback, useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { toast } from "sonner";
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
      className={`sv-poster-card group relative snap-start ${fluid ? "w-full min-w-0" : "w-40 shrink-0 sm:w-48 lg:w-52"}`}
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
        <div className="sv-poster-frame relative aspect-[2/3] overflow-hidden border border-white/10 bg-[#1a1724]">
          <PosterImage
            fileId={item.posterFileId}
            alt={item.title}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]"
          />
          {item.qualityBadges?.[0] && <span className="sv-poster-quality">{item.qualityBadges[0]}</span>}
          <span className="sv-poster-play" aria-hidden="true"><Play size={23} fill="currentColor" /></span>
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
        <h3 className="sv-poster-title mt-3 truncate text-sm font-bold leading-[1.6] text-foreground group-hover:text-[var(--sv-accent-ink)]">
          {item.title}
        </h3>
        <p className="sv-poster-meta mt-1 flex flex-wrap gap-1.5 text-xs text-muted">
          <span>{item.year ? formatNumber(item.year, lang) : t("meta.yearUnknown")}</span>
          <span>{item.type === MediaType.Movie ? t("meta.movie") : t("meta.series")}</span>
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
                if (user) favorite.mutate(item.id, {
                  onSuccess: () => toast.success(t("actions.addList")),
                  onError: () => toast.error(t("states.error")),
                });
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
  const [rail, carousel] = useEmblaCarousel({ align: "start", containScroll: "trimSnaps" });
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);
  const updateArrows = useCallback(() => {
    setCanBack(carousel?.canScrollPrev() ?? false);
    setCanForward(carousel?.canScrollNext() ?? false);
  }, [carousel]);
  useEffect(() => {
    if (!carousel) return;
    updateArrows();
    carousel.on("select", updateArrows).on("reInit", updateArrows);
    return () => { carousel.off("select", updateArrows).off("reInit", updateArrows); };
  }, [carousel, updateArrows]);
  const reduce = useReducedMotion();
  if (!items.length) return null;
  return (
    <motion.section
      className="space-y-6"
      initial={reduce ? false : { opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35 }}
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="sv-row-title text-xl font-bold tracking-tight sm:text-2xl">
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
            onClick={() => carousel?.scrollPrev()}
            disabled={!canBack}
            aria-label={t("rows.scrollBack")}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => carousel?.scrollNext()}
            disabled={!canForward}
            aria-label={t("rows.scrollForward")}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div ref={rail} className="-mx-5 overflow-hidden px-5 pb-6 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
        <div className="flex gap-4 touch-pan-y">
        {items.map((item, index) => (
          <PosterCard
            key={item.id}
            item={item}
            index={index}
            progress={progress?.find((row) => row.id === item.id)}
          />
        ))}
        </div>
      </div>
    </motion.section>
  );
}

export function PosterGrid({ items }: { items: CatalogMedia[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8">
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
      className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-6 2xl:grid-cols-8"
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="animate-pulse">
          <div className="aspect-[2/3] rounded-2xl bg-foreground/10" />
          <div className="mt-3 h-4 w-4/5 rounded bg-foreground/10" />
          <div className="mt-2 h-3 w-2/5 rounded bg-foreground/5" />
        </div>
      ))}
    </div>
  );
}
