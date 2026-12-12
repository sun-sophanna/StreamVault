import { useEffect, useState } from "react";
import { MediaType } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import {
  useCatalogDetail,
  useCatalogEpisodes,
  useContinueWatching,
} from "../catalog/api/hooks";
import { catalogLanguage, imageUrl } from "../catalog/catalogUtils";
import { CatalogError } from "../catalog/CatalogStates";
import { VideoPlayer } from "./VideoPlayer";
import { useSiteSettings } from "../settings/SiteConfigProvider";

export function WatchPage() {
  const { slug = "" } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, status } = useAuth();
  const { t, i18n } = useTranslation("player");
  const { player } = useSiteSettings();
  const lang = catalogLanguage(i18n.language);
  const detail = useCatalogDetail(slug, lang);
  const series = detail.data?.type === MediaType.Series;
  const seasons = useCatalogEpisodes(slug, lang, series);
  const progress = useContinueWatching(lang, Boolean(user));
  const [autoplayNext, setAutoplayNext] = useState(player.autoplayNext);
  useEffect(() => setAutoplayNext(player.autoplayNext), [player.autoplayNext]);
  const item = detail.data;
  const allEpisodes = seasons.data?.flatMap((season) => season.episodes) ?? [];
  const requested = params.get("episode");
  const lastEpisodeId = !requested
    ? progress.data?.find((entry) => entry.id === item?.id && entry.episodeId)
        ?.episodeId
    : null;
  const current =
    allEpisodes.find(
      (episode) => episode.id === (requested ?? lastEpisodeId),
    ) ?? allEpisodes[0];
  const currentIndex = allEpisodes.findIndex(
    (episode) => episode.id === current?.id,
  );
  const next = currentIndex >= 0 ? allEpisodes[currentIndex + 1] : undefined;
  const fileId = series ? current?.fileId : item?.fileId;
  const savedPosition =
    progress.data?.find(
      (entry) =>
        entry.id === item?.id && entry.episodeId === (current?.id ?? null),
    )?.positionSec ?? 0;
  const openEpisode = (episodeId: string) =>
    navigate(
      `/watch/${encodeURIComponent(slug)}?episode=${encodeURIComponent(episodeId)}`,
    );
  useEffect(() => {
    if (status === "anonymous")
      navigate("/login", {
        replace: true,
        state: { from: location.pathname + location.search },
      });
  }, [status, navigate, location.pathname, location.search]);
  if (
    status === "loading" ||
    (user &&
      (detail.isPending || (series && seasons.isPending) || progress.isPending))
  )
    return (
      <main className="mx-auto max-w-7xl animate-pulse px-5 py-8 sm:px-8 lg:px-12">
        <div className="aspect-video rounded-2xl bg-white/[0.07]" />
        <div className="mt-6 h-8 w-1/3 rounded bg-white/[0.07]" />
      </main>
    );
  if (!user) return null;
  if (detail.isError || seasons.isError || progress.isError)
    return (
      <main className="mx-auto max-w-7xl px-5 py-16">
        <CatalogError
          retry={() => {
            void detail.refetch();
            void seasons.refetch();
            void progress.refetch();
          }}
        />
      </main>
    );
  if (!item || !fileId)
    return (
      <main className="mx-auto max-w-7xl px-5 py-16 text-zinc-300">
        {t("unavailable")}
      </main>
    );
  const poster = item.backdropFileId ?? item.posterFileId;
  const videoTitle = current?.title ?? item.title;
  const subtitles = current?.subtitles ?? item.subtitles;
  return (
    <main className="mx-auto max-w-7xl px-5 pb-16 pt-6 sm:px-8 lg:px-12">
      <Link
        to={`/title/${encodeURIComponent(slug)}`}
        className="mb-5 inline-flex text-sm text-zinc-400 hover:text-white"
      >
        ← {t("actions.backToTitle")}
      </Link>
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <VideoPlayer
            key={`${fileId}:${current?.id ?? "movie"}`}
            fileId={fileId}
            mediaId={item.id}
            episodeId={current?.id}
            title={videoTitle}
            poster={
              poster
                ? imageUrl(poster, item.backdropFileId ? "image" : "thumbnail")
                : undefined
            }
            subtitles={subtitles}
            resumeAt={savedPosition}
            nextEpisode={next ? () => openEpisode(next.id) : undefined}
            autoplayNext={autoplayNext}
            defaultQuality={player.defaultQuality}
            watermarkText={player.watermarkText}
          />
          <div className="mt-7">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ad9bff]">
              {item.type === MediaType.Movie
                ? t("meta.movie")
                : t("meta.series")}
            </p>
            <h1 className="mt-2 text-2xl font-semibold leading-[1.6] break-words sm:text-3xl">
              {videoTitle}
            </h1>
            {current && (
              <p className="mt-1 text-sm text-zinc-400">{item.title}</p>
            )}
            <p className="mt-4 max-w-3xl whitespace-pre-line text-sm leading-[1.8] text-zinc-300">
              {current?.description || item.description}
            </p>
          </div>
        </div>
        <aside className="rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm lg:self-start">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{t("upNext.title")}</h2>
            {series && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={autoplayNext}
                  onChange={(event) => setAutoplayNext(event.target.checked)}
                  className="accent-primary"
                />
                {t("upNext.autoplay")}
              </label>
            )}
          </div>
          {series ? (
            <div className="mt-5 max-h-[65vh] space-y-2 overflow-y-auto">
              {seasons.data?.map((season) => (
                <div key={season.id}>
                  <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-primary">
                    {t("upNext.season", {
                      number: new Intl.NumberFormat(
                        lang === "km" ? "km-KH" : "en-US",
                      ).format(season.number),
                    })}
                  </h3>
                  {season.episodes.map((episode) => (
                    <button
                      type="button"
                      key={episode.id}
                      onClick={() => openEpisode(episode.id)}
                      className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition ${episode.id === current?.id ? "bg-primary/15 ring-1 ring-primary/40" : "hover:bg-muted"}`}
                    >
                      <div className="grid aspect-video w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-primary">
                        {item.posterFileId ? (
                          <img
                            loading="lazy"
                            src={imageUrl(item.posterFileId, "thumbnail")}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          "▶"
                        )}
                      </div>
                      <span className="min-w-0">
                        <span className="block line-clamp-2 text-sm font-semibold leading-[1.6] break-words">
                          {episode.title}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {episode.id === current?.id
                            ? t("upNext.nowPlaying")
                            : t("upNext.episode", {
                                number: new Intl.NumberFormat(
                                  lang === "km" ? "km-KH" : "en-US",
                                ).format(episode.number),
                              })}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-5 text-sm text-muted-foreground">{t("upNext.movie")}</p>
          )}
        </aside>
      </div>
    </main>
  );
}
