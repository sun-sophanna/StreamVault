import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { MediaPlayer, MediaProvider, Poster, Track, useMediaState, type MediaPlayerInstance } from "@vidstack/react";
import { DefaultVideoLayout, defaultLayoutIcons, type DefaultLayoutTranslations } from "@vidstack/react/player/layouts/default";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import { useTranslation } from "react-i18next";
import { getTokens } from "../../lib/authStorage";
import { useSaveProgress, useStreamToken } from "../catalog/api/hooks";
import type { CatalogSubtitle } from "../catalog/api/catalogApi";
import { streamUrl } from "../catalog/catalogUtils";
import { Maximize, Settings2 } from "lucide-react";
import { usePlatform } from "../../platform";
import { usePlayerPreferences } from "./usePlayerPreferences";
import { CaptionSettingsDialog } from "./CaptionSettingsDialog";
import { shiftWebVtt, toWebVtt } from "./captionText";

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
  startMuted?: boolean;
  pauseWhenHidden?: boolean;
}
interface Source { url: string; hls: boolean; version: number }
interface SignedTrack { id: string; url: string; label: string; locale: string }

export function VideoPlayer({ fileId, mediaId, episodeId, title, poster, subtitles,
  resumeAt, nextEpisode, autoplayNext, defaultQuality, watermarkText, thumbnailsVttUrl, startMuted = false, pauseWhenHidden = false }: PlayerProps) {
  const { t } = useTranslation("player");
  const platform = usePlatform();
  const player = useRef<MediaPlayerInstance>(null);
  const playerContainer = useRef<HTMLDivElement>(null);
  const qualities = useMediaState("qualities", player);
  const quality = useMediaState("quality", player);
  const autoQuality = useMediaState("autoQuality", player);
  const textTracks = useMediaState("textTracks", player);
  const { preferences, update: updatePreferences } = usePlayerPreferences(defaultQuality);
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const updatePreferencesRef = useRef(updatePreferences);
  updatePreferencesRef.current = updatePreferences;
  const appliedQualityChoice = useRef("");
  const hasAppliedLanguage = useRef(false);
  const suppressTrackChange = useRef(false);
  const suppressQualityChange = useRef(false);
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
  const [localTrack, setLocalTrack] = useState<SignedTrack | null>(null);
  const [localActive, setLocalActive] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [localText, setLocalText] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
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
    appliedQualityChoice.current = "";
    restorePosition.current = initialResume.current;
    setSource(null);
    setError(false);
    setHasPlayed(false);
    void issueSource();
    return () => { sourceRequest.current += 1; };
  }, [issueSource]);

  useEffect(() => {
    const choiceKey = `${source?.version}:${preferences.quality}`;
    if (!source || appliedQualityChoice.current === choiceKey || !qualities.length) return;
    suppressQualityChange.current = true;
    if (preferences.quality === "auto") {
      player.current?.qualities.autoSelect();
      appliedQualityChoice.current = choiceKey;
      queueMicrotask(() => { suppressQualityChange.current = false; });
      return;
    }
    const target = Number.parseInt(preferences.quality, 10);
    const choice = [...qualities].filter((entry) => entry.height <= target).sort((a, b) => b.height - a.height)[0];
    if (choice) {
      choice.selected = true;
      appliedQualityChoice.current = choiceKey;
    }
    queueMicrotask(() => { suppressQualityChange.current = false; });
  }, [preferences.quality, qualities, source]);

  useEffect(() => {
    if (import.meta.env.DEV && source) {
      console.info("[player] player.qualities", player.current?.qualities.toArray().map(({ height, bitrate }) => ({ height, bitrate })) ?? []);
    }
  }, [qualities, source]);

  useEffect(() => {
    const list = player.current?.qualities;
    if (!source || !list) return;
    const changed = () => {
      if (suppressQualityChange.current || list.length < 2) return;
      const next = list.auto ? "auto" : `${list.selected?.height ?? ""}p`;
      if (!["auto", "480p", "720p", "1080p"].includes(next) || next === preferencesRef.current.quality) return;
      updatePreferencesRef.current({ ...preferencesRef.current, quality: next as typeof preferences.quality });
    };
    list.addEventListener("change", changed);
    list.addEventListener("auto-change", changed);
    return () => {
      list.removeEventListener("change", changed);
      list.removeEventListener("auto-change", changed);
    };
  }, [source, preferences.quality]);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    setTracks([]);
    void Promise.all(subtitles.map(async (entry): Promise<SignedTrack | null> => {
      try {
        const signed = await subtitleMutationRef.current(entry.fileId);
        const signedUrl = streamUrl(signed.vttUrl ?? signed.url);
        let url = signedUrl;
        if (preferences.captions.delaySeconds || !signed.vttUrl) {
          const response = await fetch(signedUrl);
          if (!response.ok) return null;
          const vtt = signed.vttUrl ? await response.text() : toWebVtt(await response.text());
          url = URL.createObjectURL(new Blob([shiftWebVtt(vtt, preferences.captions.delaySeconds)], { type: "text/vtt" }));
          if (cancelled) { URL.revokeObjectURL(url); return null; }
          urls.push(url);
        }
        return { id: entry.id, url, label: entry.label, locale: entry.locale };
      } catch { return null; }
    })).then((result) => {
      if (!cancelled) setTracks(result.filter((entry): entry is SignedTrack => entry !== null));
    });
    return () => {
      cancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [subtitles, preferences.captions.delaySeconds]);

  useEffect(() => {
    if (!localText) { setLocalTrack(null); return; }
    const url = URL.createObjectURL(new Blob([shiftWebVtt(localText, preferences.captions.delaySeconds)], { type: "text/vtt" }));
    setLocalTrack({ id: "local", url, label: t("captionSettings.local"), locale: "local" });
    return () => URL.revokeObjectURL(url);
  }, [localText, preferences.captions.delaySeconds, t]);

  useEffect(() => {
    const list = player.current?.textTracks;
    if (!list || !textTracks.length) return;
    suppressTrackChange.current = true;
    for (const track of list) {
      if (track.kind !== "subtitles" && track.kind !== "captions") continue;
      const active = localActive
        ? String(track.id) === "local"
        : preferences.subtitleLanguage !== "off" && String(track.language) === preferences.subtitleLanguage;
      track.mode = active ? "showing" : "disabled";
    }
    hasAppliedLanguage.current = true;
    queueMicrotask(() => { suppressTrackChange.current = false; });
  }, [textTracks, tracks, localTrack, localActive, preferences.subtitleLanguage, source?.version]);

  const uploadLocal = async (file: File) => {
    if (!/\.(?:srt|vtt)$/i.test(file.name) || file.size > 2 * 1024 * 1024) throw new Error("Unsupported subtitle file");
    setLocalText(toWebVtt(await file.text()));
    setLocalActive(true);
  };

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

  useEffect(() => {
    if (!pauseWhenHidden || !source || !playerContainer.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry && !entry.isIntersecting) void player.current?.pause();
    });
    observer.observe(playerContainer.current);
    return () => observer.disconnect();
  }, [pauseWhenHidden, source]);

  const color = { white: "#fff", yellow: "#ffe66b", cyan: "#8ee9ff" }[preferences.captions.textColor];
  const alpha = preferences.captions.background === "none" ? 0 : preferences.captions.background === "solid" ? 1 : preferences.captions.backgroundOpacity / 100;
  const family = { khmer: '"Noto Sans Khmer", sans-serif', sans: "sans-serif", serif: "serif", mono: "monospace" }[preferences.captions.fontFamily];
  const shadow = preferences.captions.edge === "shadow" ? "0 2px 3px #000" : preferences.captions.edge === "outline" ? "-1px -1px #000, 1px -1px #000, -1px 1px #000, 1px 1px #000" : "none";
  const playerStyle = {
    "--media-user-text-color": color,
    "--media-user-text-bg": `rgba(0, 0, 0, ${alpha})`,
    "--media-user-font-size": { S: 0.8, M: 1, L: 1.25, XL: 1.5 }[preferences.captions.fontSize],
    "--media-user-font-family": family,
    "--media-user-text-shadow": shadow,
    "--media-cue-line-height": "calc(var(--cue-font-size) * 1.6)",
    "--sv-caption-bottom": `${preferences.captions.verticalPosition}%`,
  } as CSSProperties & Record<`--${string}`, string | number>;
  const qualityHeights = [...new Set(qualities.map((entry) => entry.height))].sort((a, b) => b - a);
  const qualityHint = !source?.hls ? t("captionSettings.directStream") : t("captionSettings.qualityUnavailable");

  return (
    <div>
    <div ref={playerContainer} className="video-player relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl shadow-black/40">
      {source && (
        <MediaPlayer key={source.version} ref={player} title={title} src={{ src: source.url, type: source.hls ? "application/x-mpegurl" : "video/mp4" }}
          autoPlay playsInline muted={startMuted} aspectRatio="16/9" className="h-full w-full" style={playerStyle}
          onTextTrackChange={(track) => {
            if (!hasAppliedLanguage.current || suppressTrackChange.current) return;
            if (String(track?.id) === "local") { setLocalActive(true); return; }
            setLocalActive(false);
            const language = String(track?.language ?? "off");
            if (language !== "off" && language !== "km" && language !== "en") return;
            if (language !== preferencesRef.current.subtitleLanguage)
              updatePreferencesRef.current({ ...preferencesRef.current, subtitleLanguage: language });
          }}
          onTimeUpdate={(detail) => { currentTime.current = detail.currentTime; }}
          onPlaying={() => setHasPlayed(true)}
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
            {poster && !hasPlayed && <Poster src={poster} alt={title} className="object-contain" />}
            {tracks.map((track) => <Track key={track.id} src={track.url} kind="subtitles" label={track.label} lang={track.locale} />)}
            {localTrack && <Track key={localTrack.url} id="local" src={localTrack.url} kind="subtitles" label={localTrack.label} lang="local" />}
          </MediaProvider>
          <DefaultVideoLayout icons={defaultLayoutIcons} colorScheme="dark" translations={t("vidstack", { returnObjects: true }) as DefaultLayoutTranslations} thumbnails={thumbnailsVttUrl} seekStep={10} playbackRates={[0.5, 0.75, 1, 1.25, 1.5, 2]}
            slots={{ settingsMenuItemsEnd: <button type="button" className="vds-menu-item" onClick={() => setSettingsOpen(true)}><Settings2 size={18} /> {t("captionSettings.settings")}</button> }} />
        </MediaPlayer>
      )}
      {watermarkText && <span className="pointer-events-none absolute right-4 top-4 z-10 rounded-lg bg-black/45 px-3 py-1 text-xs font-semibold text-white/80">{watermarkText}</span>}
      {error && <div role="alert" className="absolute inset-0 z-20 grid place-items-center bg-black/85 p-6 text-center"><div><p className="text-rose-200">{t("errors.playback")}</p><button type="button" onClick={() => { retryCount.current = 0; setError(false); void issueSource(); }} className="mt-4 rounded-full bg-primary px-5 py-2 font-semibold text-primary-foreground">{t("actions.retry")}</button></div></div>}
      {!source && !error && <div className="absolute inset-0 grid place-items-center bg-black/70 text-zinc-300">{t("actions.loading")}</div>}
    </div>
    <div className="mt-3 flex items-center justify-between gap-3 text-sm text-muted-foreground">
      <span>{source && (source.hls && qualityHeights.length > 1
        ? quality?.height ? t(autoQuality ? "captionSettings.autoPlaying" : "captionSettings.currentQuality", { level: quality.height }) : t("controls.auto")
        : qualityHint)}</span>
      <div className="flex gap-2">{platform.isMiniApp && <button type="button" aria-label={t("actions.fullscreen")} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-foreground" onClick={() => void platform.fullscreen(document.querySelector<HTMLElement>(".video-player") ?? undefined)}><Maximize size={16} /></button>}
      <button type="button" className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border px-3 py-2 text-foreground hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={() => setSettingsOpen(true)}>
        <Settings2 size={16} />{t("captionSettings.settings")}
      </button>
      </div>
    </div>
    <CaptionSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} preferences={preferences} onChange={updatePreferences}
      languages={[...new Set(subtitles.map((entry) => entry.locale))]} hasLocalTrack={Boolean(localTrack)} localActive={localActive}
      onLocalActiveChange={setLocalActive} onUpload={uploadLocal} qualities={qualityHeights} autoQuality={autoQuality}
      playingHeight={quality?.height ?? null} isHls={Boolean(source?.hls)} />
    </div>
  );
}
