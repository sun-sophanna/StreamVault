import { useCallback, useEffect, useRef, useState } from "react";
import { MediaPlayer, MediaProvider, Poster, Track, useMediaState, type MediaPlayerInstance } from "@vidstack/react";
import { DefaultVideoLayout, defaultLayoutIcons, type DefaultLayoutTranslations } from "@vidstack/react/player/layouts/default";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import { useTranslation } from "react-i18next";
import { getTokens } from "../../lib/authStorage";
import { useSaveProgress, useStreamToken } from "../catalog/api/hooks";
import type { CatalogSubtitle } from "../catalog/api/catalogApi";
import { streamUrl } from "../catalog/catalogUtils";

interface PlayerProps {
  fileId: string;
  mediaId: string;
  episodeId?: string;
  title: string;
  poster?: string;
  subtitles: CatalogSubtitle[];
  resumeAt: number;
  nextEpisode?: () => void;
  autoplayNext: boolean;
  defaultQuality: "auto" | "480p" | "720p" | "1080p";
  watermarkText: string;
  thumbnailsVttUrl?: string;
}
interface Source { url: string; hls: boolean; version: number }
interface SignedTrack { id: string; url: string; label: string; locale: string }

function asWebVtt(raw: string): string {
  const content = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  return /^WEBVTT(?:\s|$)/.test(content)
    ? content
    : `WEBVTT\n\n${content.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")}`;
}

export function VideoPlayer({ fileId, mediaId, episodeId, title, poster, subtitles,
  resumeAt, nextEpisode, autoplayNext, defaultQuality, watermarkText, thumbnailsVttUrl }: PlayerProps) {
  const { t } = useTranslation("player");
  const player = useRef<MediaPlayerInstance>(null);
  const qualities = useMediaState("qualities", player);
  const appliedQualityVersion = useRef(-1);
  const sourceRequest = useRef(0);
  const retryCount = useRef(0);
  const directFallback = useRef<string | null>(null);
  const restorePosition = useRef(resumeAt);
  const initialResume = useRef(resumeAt);
  const currentTime = useRef(0);
  const lastSaved = useRef(-1);
  const saveTimer = useRef<number | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [tracks, setTracks] = useState<SignedTrack[]>([]);
  const [error, setError] = useState(false);
  const streamToken = useStreamToken();
  const subtitleToken = useStreamToken();
  const saveProgress = useSaveProgress();
  const tokenMutationRef = useRef(streamToken.mutateAsync);
  tokenMutationRef.current = streamToken.mutateAsync;
  const subtitleMutationRef = useRef(subtitleToken.mutateAsync);
  subtitleMutationRef.current = subtitleToken.mutateAsync;
  const saveMutationRef = useRef(saveProgress.mutate);
  saveMutationRef.current = saveProgress.mutate;

  const issueSource = useCallback(async () => {
    const request = ++sourceRequest.current;
    try {
      const result = await tokenMutationRef.current(fileId);
      if (request !== sourceRequest.current) return;
      directFallback.current = streamUrl(result.url);
      const path = result.hlsUrl ?? result.url;
      setSource((previous) => ({
        url: streamUrl(path),
        hls: Boolean(result.hlsUrl) || /\.m3u8(?:\?|$)/i.test(path),
        version: (previous?.version ?? 0) + 1,
      }));
      setError(false);
    } catch {
      if (request === sourceRequest.current) setError(true);
    }
  }, [fileId]);

  useEffect(() => {
    retryCount.current = 0;
    appliedQualityVersion.current = -1;
    restorePosition.current = initialResume.current;
    setSource(null);
    setError(false);
    void issueSource();
    return () => { sourceRequest.current += 1; };
  }, [issueSource]);

  useEffect(() => {
    if (!source || defaultQuality === "auto" || appliedQualityVersion.current === source.version || !qualities.length) return;
    const target = Number.parseInt(defaultQuality, 10);
    const choice = [...qualities].filter((entry) => entry.height <= target).sort((a, b) => b.height - a.height)[0];
    if (choice) {
      choice.selected = true;
      appliedQualityVersion.current = source.version;
    }
  }, [defaultQuality, qualities, source]);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    setTracks([]);
    void Promise.all(subtitles.map(async (entry): Promise<SignedTrack | null> => {
      try {
        const signed = await subtitleMutationRef.current(entry.fileId);
        const response = await fetch(streamUrl(signed.url));
        if (!response.ok) return null;
        const url = URL.createObjectURL(new Blob([asWebVtt(await response.text())], { type: "text/vtt" }));
        if (cancelled) { URL.revokeObjectURL(url); return null; }
        urls.push(url);
        return { id: entry.id, url, label: entry.label, locale: entry.locale };
      } catch { return null; }
    })).then((result) => {
      if (!cancelled) setTracks(result.filter((entry): entry is SignedTrack => entry !== null));
    });
    return () => {
      cancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [subtitles]);

  const retrySource = useCallback(() => {
    if (retryCount.current >= 1) {
      const fallback = directFallback.current;
      if (source?.hls && fallback) {
        restorePosition.current = currentTime.current;
        setSource((previous) => ({ url: fallback, hls: false, version: (previous?.version ?? 0) + 1 }));
        return;
      }
      setError(true);
      return;
    }
    retryCount.current += 1;
    restorePosition.current = currentTime.current;
    void issueSource();
  }, [issueSource, source?.hls]);

  const persist = useCallback((immediate = false) => {
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    const positionSec = Math.floor(currentTime.current);
    if (positionSec <= 0 || positionSec === lastSaved.current || !Number.isFinite(positionSec)) return;
    const write = () => {
      lastSaved.current = positionSec;
      saveMutationRef.current({ mediaId, episodeId, positionSec });
    };
    if (immediate) write();
    else saveTimer.current = window.setTimeout(write, 450);
  }, [episodeId, mediaId]);

  useEffect(() => {
    const interval = window.setInterval(() => { if (player.current && !player.current.paused) persist(); }, 10_000);
    const pageHide = () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      const positionSec = Math.floor(currentTime.current);
      const accessToken = getTokens()?.accessToken;
      if (!accessToken || positionSec <= 0) return;
      void fetch(streamUrl("/watch/progress"), {
        method: "PUT", keepalive: true,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ mediaId, episodeId, positionSec }),
      }).catch(() => undefined);
    };
    window.addEventListener("pagehide", pageHide);
    return () => { window.clearInterval(interval); window.removeEventListener("pagehide", pageHide); persist(true); };
  }, [episodeId, mediaId, persist]);

  return (
    <div className="video-player relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl shadow-black/40">
      {source && (
        <MediaPlayer key={source.version} ref={player} title={title} src={{ src: source.url, type: source.hls ? "application/x-mpegurl" : "video/mp4" }}
          autoPlay playsInline aspectRatio="16/9" className="h-full w-full"
          onTimeUpdate={(detail) => { currentTime.current = detail.currentTime; }}
          onPause={() => persist(true)}
          onEnded={() => { persist(true); if (autoplayNext) nextEpisode?.(); }}
          onCanPlay={() => {
            const instance = player.current;
            if (!instance) return;
            if (restorePosition.current > 0 && restorePosition.current < instance.duration - 5)
              instance.currentTime = restorePosition.current;
            restorePosition.current = 0;
          }}
          onError={retrySource}
        >
          <MediaProvider>
            {poster && <Poster src={poster} alt={title} className="absolute inset-0 h-full w-full object-contain" />}
            {tracks.map((track) => <Track key={track.id} src={track.url} kind="subtitles" label={track.label} lang={track.locale} />)}
          </MediaProvider>
          <DefaultVideoLayout icons={defaultLayoutIcons} colorScheme="dark" translations={t("vidstack", { returnObjects: true }) as DefaultLayoutTranslations} thumbnails={thumbnailsVttUrl} seekStep={10} playbackRates={[0.5, 0.75, 1, 1.25, 1.5, 2]} />
        </MediaPlayer>
      )}
      {watermarkText && <span className="pointer-events-none absolute right-4 top-4 z-10 rounded-lg bg-black/45 px-3 py-1 text-xs font-semibold text-white/80">{watermarkText}</span>}
      {error && <div role="alert" className="absolute inset-0 z-20 grid place-items-center bg-black/85 p-6 text-center"><div><p className="text-rose-200">{t("errors.playback")}</p><button type="button" onClick={() => { retryCount.current = 0; setError(false); void issueSource(); }} className="mt-4 rounded-full bg-primary px-5 py-2 font-semibold text-primary-foreground">{t("actions.retry")}</button></div></div>}
      {!source && !error && <div className="absolute inset-0 grid place-items-center bg-black/70 text-zinc-300">{t("actions.loading")}</div>}
    </div>
  );
}
