import { useEffect, useRef, useState } from "react";
import { MediaType } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { formatNumber } from "../../lib/formatters";
import {
  useCatalogDetail,
  useCatalogEpisodes,
  useContinueWatching,
  useFavorites,
  useSaveProgress,
  useStreamToken,
  useToggleFavorite,
} from "./api/hooks";
import type { CatalogEpisode } from "./api/catalogApi";
import { catalogLanguage, imageUrl, streamUrl } from "./catalogUtils";
import { CatalogError } from "./CatalogStates";

function Playback({
  fileId,
  mediaId,
  episodeId,
  onClose,
}: {
  fileId: string;
  mediaId: string;
  episodeId?: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("catalog");
  const token = useStreamToken();
  const save = useSaveProgress();
  const video = useRef<HTMLVideoElement>(null);
  const lastSaved = useRef(0);
  const lang = catalogLanguage(i18n.language);
  const progress = useContinueWatching(lang, true);
  const resumeAt =
    progress.data?.find(
      (item) => item.id === mediaId && item.episodeId === (episodeId ?? null),
    )?.positionSec ?? 0;
  useEffect(() => {
    void token.mutateAsync(fileId).catch(() => undefined);
  }, [fileId]);
  const record = () => {
    const positionSec = Math.floor(video.current?.currentTime ?? 0);
    if (positionSec === lastSaved.current) return;
    lastSaved.current = positionSec;
    save.mutate({ mediaId, episodeId, positionSec });
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("player.title")}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/95 p-3 sm:p-8"
    >
      <button
        type="button"
        onClick={() => {
          record();
          onClose();
        }}
        className="absolute right-4 top-4 rounded-full bg-white/15 px-5 py-2 text-sm font-semibold hover:bg-white/25"
      >
        {t("actions.close")}
      </button>
      {token.isPending && (
        <div className="text-zinc-300">{t("player.loading")}</div>
      )}
      {token.isError && (
        <CatalogError retry={() => void token.mutateAsync(fileId)} />
      )}
      {token.data && (
        <video
          ref={video}
          autoPlay
          controls
          playsInline
          className="max-h-[85vh] w-full max-w-6xl rounded-2xl bg-black"
          src={streamUrl(token.data.url)}
          onLoadedMetadata={(event) => {
            if (resumeAt > 0 && resumeAt < event.currentTarget.duration - 10)
              event.currentTarget.currentTime = resumeAt;
          }}
          onTimeUpdate={(event) => {
            if (
              Math.floor(event.currentTarget.currentTime) - lastSaved.current >=
              10
            )
              record();
          }}
          onPause={record}
          onEnded={record}
        />
      )}
    </div>
  );
}

export function TitlePage() {
  const { slug = "" } = useParams();
  const { t, i18n } = useTranslation("catalog");
  const { user, status } = useAuth();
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
  const [selected, setSelected] = useState<CatalogEpisode | null>(null);
  const [playing, setPlaying] = useState(false);
  const item = detail.data;
  const firstEpisode = episodes.data?.flatMap((season) => season.episodes)[0];
  const playFile =
    item?.type === MediaType.Series
      ? (selected ?? firstEpisode)?.fileId
      : item?.fileId;
  const playEpisodeId =
    item?.type === MediaType.Series
      ? (selected ?? firstEpisode)?.id
      : undefined;
  useEffect(() => {
    if (
      !item ||
      !playFile ||
      new URLSearchParams(location.search).get("play") !== "1"
    )
      return;
    if (status === "authenticated") setPlaying(true);
    else if (status === "anonymous")
      navigate("/login", {
        state: { from: location.pathname + location.search },
      });
  }, [item, playFile, location.pathname, location.search, navigate, status]);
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
  const play = () => {
    if (!user) {
      navigate("/login", {
        state: { from: location.pathname + location.search },
      });
      return;
    }
    if (playFile) setPlaying(true);
  };
  return (
    <main className="mx-auto max-w-7xl px-5 pb-16 pt-6 sm:px-8 lg:px-12">
      <div className="relative isolate flex min-h-[440px] items-end overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#362663] to-[#0b0a11] p-7 sm:p-12 lg:p-16">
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
          <div className="mt-4 flex flex-wrap gap-3 text-sm text-zinc-200">
            {item.year && <span>{formatNumber(item.year, lang)}</span>}
            {item.rating !== null && (
              <span>★ {formatNumber(item.rating, lang)}</span>
            )}
            {item.genres.map((genre) => (
              <Link
                key={genre.id}
                to={`/search?genre=${encodeURIComponent(genre.slug)}`}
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
              onClick={play}
              disabled={!playFile}
              className="rounded-full bg-[#6d4aff] px-6 py-3 font-semibold hover:bg-[#8062ff] disabled:opacity-50"
            >
              ▶ {t("actions.play")}
            </button>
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
      {item.type === MediaType.Series && (
        <section className="mt-12">
          <h2 className="text-2xl font-semibold">{t("detail.episodes")}</h2>
          {episodes.isPending ? (
            <div className="mt-6 h-24 animate-pulse rounded-2xl bg-white/[0.06]" />
          ) : episodes.isError ? (
            <CatalogError retry={() => void episodes.refetch()} />
          ) : episodes.data?.length ? (
            <div className="mt-6 space-y-8">
              {episodes.data.map((season) => (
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
                          setSelected(episode);
                          if (!user) {
                            navigate("/login", {
                              state: { from: location.pathname },
                            });
                            return;
                          }
                          setPlaying(true);
                        }}
                        className="flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-left transition hover:border-[#6d4aff]/60 hover:bg-white/[0.08]"
                      >
                        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#6d4aff]/20 text-[#c4b5ff]">
                          ▶
                        </span>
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
      {playing && playFile && (
        <Playback
          key={playFile}
          fileId={playFile}
          mediaId={item.id}
          episodeId={playEpisodeId}
          onClose={() => {
            setPlaying(false);
            navigate(location.pathname, { replace: true });
          }}
        />
      )}
    </main>
  );
}
