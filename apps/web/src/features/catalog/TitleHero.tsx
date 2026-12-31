import { MediaType } from "@streamvault/shared";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Heart, Play, Video } from "lucide-react";
import type { SupportedLanguage } from "../../i18n";
import { formatNumber } from "../../lib/formatters";
import type { CatalogDetail } from "./api/catalogApi";
import { imageUrl } from "./catalogUtils";

interface Props {
  item: CatalogDetail;
  lang: SupportedLanguage;
  canWatch: boolean;
  trailerPending: boolean;
  favoritePending: boolean;
  isFavorite: boolean;
  onWatch: () => void;
  onTrailer: () => void;
  onFavorite: () => void;
}

export function TitleHero({ item, lang, canWatch, trailerPending, favoritePending, isFavorite,
  onWatch, onTrailer, onFavorite }: Props) {
  const { t } = useTranslation("catalog");
  const director = item.people.find((person) => person.role === "director")?.person.name;
  const cast = item.people.filter((person) => person.role === "actor").slice(0, 5).map((person) => person.person.name).join(", ");
  const backdrop = item.backdropFileId ?? item.posterFileId;
  const facts = [
    [t("detail.released"), item.year ? formatNumber(item.year, lang) : null],
    [t("detail.duration"), item.runtimeMinutes ? t("detail.minutes", { number: formatNumber(item.runtimeMinutes, lang) }) : null],
    [t("detail.country"), item.country],
    [t("detail.language"), item.originalLanguage],
    [t("detail.studio"), null],
    [t("detail.cast"), cast],
  ];
  return <>
    <nav className="sv-title-breadcrumb" aria-label={t("detail.breadcrumb")}>
      <Link to="/">{t("detail.home")}</Link><span>/</span>
      <Link to={item.type === MediaType.Movie ? "/movies" : "/series"}>{item.type === MediaType.Movie ? t("browse.movies") : t("browse.series")}</Link>
      <span>/</span><span aria-current="page">{item.title}</span>
    </nav>
    <section className="sv-title-hero">
      <div className="sv-title-backdrop">
        {backdrop && <img src={imageUrl(backdrop, item.backdropFileId ? "image" : "thumbnail")} alt="" />}
        <div className="sv-title-backdrop-shade" />
        <button type="button" className="sv-title-big-play" onClick={onWatch} disabled={!canWatch} aria-label={t("detail.watchNow")}>
          <Play size={32} fill="currentColor" />
        </button>
      </div>
      <div className="sv-title-overview">
        <div className="sv-title-poster">
          {item.posterFileId ? <img src={imageUrl(item.posterFileId, "image")} alt={item.title} /> :
            <span>{t("poster.fallback")}</span>}
        </div>
        <div className="sv-title-copy">
          <div className="sv-title-actions">
            <button type="button" className="sv-title-watch" onClick={onWatch} disabled={!canWatch}><Play size={18} fill="currentColor" />{t("detail.watchNow")}</button>
            {(item.trailerUrl || item.trailerFileId) && <button type="button" className="sv-title-secondary" onClick={onTrailer} disabled={trailerPending}><Video size={17} />{t("detail.trailer")}</button>}
            <button type="button" className="sv-title-secondary" onClick={onFavorite} disabled={favoritePending} aria-pressed={isFavorite}>
              <Heart size={17} fill={isFavorite ? "currentColor" : "none"} />
              {t(isFavorite ? "actions.removeList" : "actions.addList")}
            </button>
          </div>
          <h1>{item.title}</h1>
          {item.originalTitle && item.originalTitle !== item.title && <p className="sv-title-original">{item.originalTitle}</p>}
          <div className="sv-title-badges">
            {item.qualityBadges?.map((badge) => <span key={badge} className="sv-title-quality">{badge}</span>)}
            {item.rating !== null && <span className="sv-title-rating">★ {formatNumber(item.rating, lang)}</span>}
            {item.ageRating && <span>{item.ageRating}</span>}
          </div>
          <p className="sv-title-summary">
            {[item.title, item.year ? formatNumber(item.year, lang) : null, item.genres.map((genre) => genre.name).join(", "), director].filter(Boolean).join(" · ")}
          </p>
          <p className="sv-title-description">{item.description}</p>
          <dl className="sv-title-facts">
            {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || t("detail.unknown")}</dd></div>)}
            <div className="sv-title-facts-genres"><dt>{t("detail.genres")}</dt><dd>
              {item.genres.length ? item.genres.map((genre) => <Link key={genre.id} to={`/search?genreIds=${encodeURIComponent(genre.id)}`}>{genre.name}</Link>) : t("detail.unknown")}
            </dd></div>
          </dl>
        </div>
      </div>
    </section>
  </>;
}
