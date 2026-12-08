import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MediaType } from "@streamvault/shared";
import { formatNumber } from "../../lib/formatters";
import type { SupportedLanguage } from "../../i18n";
import type { CatalogMedia, ContinueItem } from "./api/catalogApi";
import { imageUrl, progressPercent } from "./catalogUtils";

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
  return fileId ? (
    <img
      loading="lazy"
      decoding="async"
      src={imageUrl(fileId, "thumbnail")}
      onError={(event) => {
        const fallback = imageUrl(fileId, "image");
        if (event.currentTarget.src !== fallback)
          event.currentTarget.src = fallback;
        else event.currentTarget.hidden = true;
      }}
      alt={alt}
      className={className ?? "h-full w-full object-cover"}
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
}: {
  item: CatalogMedia;
  progress?: ContinueItem;
}) {
  const { t, i18n } = useTranslation("catalog");
  const lang: SupportedLanguage = i18n.language.startsWith("en") ? "en" : "km";
  const percent = progress
    ? progressPercent(progress.positionSec, progress.durationSec)
    : 0;
  return (
    <Link
      to={
        progress
          ? `/watch/${encodeURIComponent(item.slug)}${progress.episodeId ? `?episode=${encodeURIComponent(progress.episodeId)}` : ""}`
          : `/title/${encodeURIComponent(item.slug)}`
      }
      className="group block w-36 shrink-0 snap-start sm:w-44 lg:w-48"
      aria-label={item.title}
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-[#1a1724] shadow-lg shadow-black/20 transition duration-300 group-hover:-translate-y-2 group-hover:border-[#6d4aff]/70 group-hover:shadow-[0_18px_36px_rgba(45,30,100,.45)] group-focus-visible:-translate-y-2">
        <PosterImage
          fileId={item.posterFileId}
          alt={item.title}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]"
        />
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
      <h3 className="mt-3 line-clamp-2 min-h-[2.8em] text-sm font-semibold leading-[1.6] break-words text-zinc-100 group-hover:text-white">
        {item.title}
      </h3>
      <p className="mt-0.5 text-xs text-zinc-500">
        {item.year ? formatNumber(item.year, lang) : t("meta.yearUnknown")} ·{" "}
        {item.type === MediaType.Movie ? t("meta.movie") : t("meta.series")}
      </p>
    </Link>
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
  if (!items.length) return null;
  return (
    <section className="space-y-5">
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
      </div>
      <div className="-mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-6 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
        {items.map((item) => (
          <PosterCard
            key={item.id}
            item={item}
            progress={progress?.find((row) => row.id === item.id)}
          />
        ))}
      </div>
    </section>
  );
}

export function PosterGrid({ items }: { items: CatalogMedia[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-5 xl:grid-cols-6">
      {items.map((item) => (
        <div key={item.id} className="min-w-0">
          <PosterCard item={item} />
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
