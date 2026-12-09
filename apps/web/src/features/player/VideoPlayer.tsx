import { useCallback, useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { UserLocale } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { getTokens } from "../../lib/authStorage";
import { useSaveProgress, useStreamToken } from "../catalog/api/hooks";
import type { CatalogSubtitle } from "../catalog/api/catalogApi";
import { catalogLanguage, streamUrl } from "../catalog/catalogUtils";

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
}
interface Source {
  url: string;
  hls: boolean;
  version: number;
}
interface Quality {
  index: number;
  height: number;
}

function clock(seconds: number, locale: UserLocale): string {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const formatter = new Intl.NumberFormat(
    locale === UserLocale.Khmer ? "km-KH" : "en-US",
    { minimumIntegerDigits: 2, useGrouping: false },
  );
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const remainder = value % 60;
  return hours
    ? `${formatter.format(hours)}:${formatter.format(minutes)}:${formatter.format(remainder)}`
    : `${formatter.format(minutes)}:${formatter.format(remainder)}`;
}

function asWebVtt(raw: string): string {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (/^WEBVTT(?:\s|$)/.test(text)) return text;
  return `WEBVTT\n\n${text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")}`;
}

export function VideoPlayer({
  fileId,
  mediaId,
  episodeId,
  title,
  poster,
  subtitles,
  resumeAt,
  nextEpisode,
  autoplayNext,
  defaultQuality,
  watermarkText,
}: PlayerProps) {
  const { t, i18n } = useTranslation("player");
  const locale = catalogLanguage(i18n.language);
  const video = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const hls = useRef<Hls | null>(null);
  const retryCount = useRef(0);
  const sourceRequest = useRef(0);
  const directFallback = useRef<string | null>(null);
  const restorePosition = useRef<number | null>(null);
  const initialResume = useRef(resumeAt);
  const currentTime = useRef(0);
  const lastSaved = useRef(-1);
  const saveTimer = useRef<number | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [qualities, setQualities] = useState<Quality[]>([]);
  const [quality, setQuality] = useState(-1);
  const [subtitle, setSubtitle] = useState("off");
  const [trackUrl, setTrackUrl] = useState<string | null>(null);
  const streamToken = useStreamToken();
  const subtitleToken = useStreamToken();
  const saveProgress = useSaveProgress();
  const saveMutation = saveProgress.mutate;
  const tokenMutation = streamToken.mutateAsync;
  const subtitleMutation = subtitleToken.mutateAsync;
  const tokenMutationRef = useRef(tokenMutation);
  tokenMutationRef.current = tokenMutation;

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
    restorePosition.current = initialResume.current;
    setSource(null);
    setError(false);
    void issueSource();
    return () => {
      sourceRequest.current += 1;
    };
  }, [issueSource]);

  const retrySource = useCallback(() => {
    if (retryCount.current >= 1) {
      const fallback = directFallback.current;
      if (source?.hls && fallback) {
        restorePosition.current = currentTime.current;
        setSource((previous) => ({
          url: fallback,
          hls: false,
          version: (previous?.version ?? 0) + 1,
        }));
        return;
      }
      setError(true);
      return;
    }
    retryCount.current += 1;
    restorePosition.current = currentTime.current;
    void issueSource();
  }, [issueSource, source?.hls]);

  useEffect(() => {
    const element = video.current;
    if (!element || !source) return;
    let cancelled = false;
    let instance: Hls | null = null;
    setQualities([]);
    setQuality(-1);
    async function attach() {
      if (!element || !source) return;
      if (source.hls) {
        const { default: HlsClass } = await import("hls.js");
        if (cancelled) return;
        if (HlsClass.isSupported()) {
          instance = new HlsClass();
          hls.current = instance;
          instance.on(HlsClass.Events.MANIFEST_PARSED, () => {
            if (cancelled || !instance) return;
            const levels = instance.levels.map((level, index) => ({
              index,
              height: level.height,
            }));
            setQualities(levels);
            const target =
              defaultQuality === "auto"
                ? 0
                : Number.parseInt(defaultQuality, 10);
            const selected = target
              ? [...levels]
                  .filter((level) => level.height <= target)
                  .sort((a, b) => b.height - a.height)[0]
              : undefined;
            if (selected) {
              instance.currentLevel = selected.index;
              setQuality(selected.index);
            }
          });
          instance.on(HlsClass.Events.ERROR, (_event, data) => {
            if (data.fatal && !cancelled) retrySource();
          });
          instance.attachMedia(element);
          instance.loadSource(source.url);
          return;
        }
        if (!element.canPlayType("application/vnd.apple.mpegurl")) {
          setError(true);
          return;
        }
      }
      element.src = source.url;
      element.load();
    }
    void attach();
    return () => {
      cancelled = true;
      instance?.destroy();
      if (hls.current === instance) hls.current = null;
      element.pause();
      element.removeAttribute("src");
      element.load();
    };
  }, [source, retrySource, defaultQuality]);

  useEffect(() => {
    const choice = subtitles.find((item) => item.id === subtitle);
    if (!choice) {
      setTrackUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    void (async () => {
      try {
        const signed = await subtitleMutation(choice.fileId);
        const response = await fetch(streamUrl(signed.url));
        if (!response.ok) throw new Error("Subtitle unavailable");
        objectUrl = URL.createObjectURL(
          new Blob([asWebVtt(await response.text())], { type: "text/vtt" }),
        );
        if (cancelled) URL.revokeObjectURL(objectUrl);
        else setTrackUrl(objectUrl);
      } catch {
        if (!cancelled) setTrackUrl(null);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [subtitle, subtitles, subtitleMutation]);

  const persist = useCallback(
    (immediate = false) => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      const positionSec = Math.floor(currentTime.current);
      if (
        positionSec <= 0 ||
        positionSec === lastSaved.current ||
        !Number.isFinite(positionSec)
      )
        return;
      const write = () => {
        lastSaved.current = positionSec;
        saveMutation({ mediaId, episodeId, positionSec });
      };
      if (immediate) write();
      else saveTimer.current = window.setTimeout(write, 450);
    },
    [episodeId, mediaId, saveMutation],
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (video.current && !video.current.paused) persist();
    }, 10_000);
    const pageHide = () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      const positionSec = Math.floor(currentTime.current);
      const accessToken = getTokens()?.accessToken;
      if (!accessToken || positionSec <= 0) return;
      void fetch(streamUrl("/watch/progress"), {
        method: "PUT",
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ mediaId, episodeId, positionSec }),
      }).catch(() => undefined);
    };
    window.addEventListener("pagehide", pageHide);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pagehide", pageHide);
      persist(true);
    };
  }, [episodeId, mediaId, persist]);

  const togglePlay = useCallback(() => {
    const element = video.current;
    if (!element) return;
    if (element.paused) void element.play().catch(() => setError(true));
    else element.pause();
  }, []);
  const seek = useCallback((seconds: number) => {
    if (video.current && Number.isFinite(video.current.duration)) {
      currentTime.current = Math.min(
        video.current.duration,
        Math.max(0, video.current.currentTime + seconds),
      );
      video.current.currentTime = currentTime.current;
    }
  }, []);
  const toggleMute = useCallback(() => {
    if (video.current) video.current.muted = !video.current.muted;
  }, []);
  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) void frame.current?.requestFullscreen();
    else void document.exitFullscreen();
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(target.tagName))
      )
        return;
      if ([" ", "ArrowLeft", "ArrowRight", "f", "m"].includes(event.key))
        event.preventDefault();
      if (event.key === " ") togglePlay();
      if (event.key === "ArrowLeft") seek(-10);
      if (event.key === "ArrowRight") seek(10);
      if (event.key.toLowerCase() === "f") toggleFullscreen();
      if (event.key.toLowerCase() === "m") toggleMute();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [seek, toggleFullscreen, toggleMute, togglePlay]);

  const activeSubtitle = subtitles.find((item) => item.id === subtitle);
  return (
    <div
      ref={frame}
      className="video-player group relative overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl shadow-black/50"
    >
      <video
        ref={video}
        autoPlay
        playsInline
        poster={poster}
        aria-label={title}
        className="aspect-video w-full bg-black object-contain"
        onClick={togglePlay}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          persist(true);
        }}
        onTimeUpdate={(event) => {
          currentTime.current = event.currentTarget.currentTime;
          setTime(event.currentTarget.currentTime);
        }}
        onDurationChange={(event) => setDuration(event.currentTarget.duration)}
        onProgress={(event) => {
          const element = event.currentTarget;
          if (element.buffered.length)
            setBuffered(element.buffered.end(element.buffered.length - 1));
        }}
        onVolumeChange={(event) => {
          setVolume(event.currentTarget.volume);
          setMuted(event.currentTarget.muted);
        }}
        onLoadedMetadata={(event) => {
          const at = restorePosition.current;
          if (at !== null && at > 0 && at < event.currentTarget.duration - 5) {
            currentTime.current = at;
            event.currentTarget.currentTime = at;
          }
          restorePosition.current = null;
          void event.currentTarget.play().catch(() => undefined);
        }}
        onError={() => {
          if (!source?.hls) retrySource();
        }}
        onEnded={() => {
          persist(true);
          if (autoplayNext) nextEpisode?.();
        }}
      >
        {activeSubtitle && trackUrl && (
          <track
            key={trackUrl}
            kind="subtitles"
            src={trackUrl}
            srcLang={activeSubtitle.locale}
            label={activeSubtitle.label}
            default
          />
        )}
      </video>
      {watermarkText && (
        <span className="pointer-events-none absolute right-4 top-4 rounded-lg bg-black/45 px-3 py-1 text-xs font-semibold text-white/80">
          {watermarkText}
        </span>
      )}
      {error && (
        <div
          role="alert"
          className="absolute inset-0 grid place-items-center bg-black/85 p-6 text-center"
        >
          <div>
            <p className="text-rose-200">{t("errors.playback")}</p>
            <button
              type="button"
              onClick={() => {
                retryCount.current = 0;
                setError(false);
                void issueSource();
              }}
              className="mt-4 rounded-full bg-[#6d4aff] px-5 py-2 font-semibold"
            >
              {t("actions.retry")}
            </button>
          </div>
        </div>
      )}
      {!source && !error && (
        <div className="absolute inset-0 grid place-items-center bg-black/70 text-zinc-300">
          {t("actions.loading")}
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/85 to-transparent px-3 pb-3 pt-10 sm:px-5 sm:pb-5">
        <div className="relative mb-3 h-2 rounded-full bg-white/20">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-white/25"
            style={{
              width: `${duration ? Math.min(100, (buffered / duration) * 100) : 0}%`,
            }}
          />
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-[#6d4aff]"
            style={{
              width: `${duration ? Math.min(100, (time / duration) * 100) : 0}%`,
            }}
          />
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={Math.min(time, duration || 1)}
            onChange={(event) => {
              currentTime.current = Number(event.target.value);
              if (video.current)
                video.current.currentTime = currentTime.current;
              setTime(currentTime.current);
            }}
            aria-label={t("controls.seek")}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs sm:gap-3 sm:text-sm">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? t("controls.pause") : t("controls.play")}
            className="rounded-full px-2 py-1 text-xl hover:bg-white/15"
          >
            {playing ? "Ⅱ" : "▶"}
          </button>
          <span className="tabular-nums text-zinc-200">
            {clock(time, locale)} / {clock(duration, locale)}
          </span>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? t("controls.unmute") : t("controls.mute")}
            className="ml-auto rounded-full px-2 py-1 hover:bg-white/15"
          >
            {muted ? "◌" : "◖))"}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(event) => {
              if (video.current) {
                video.current.volume = Number(event.target.value);
                video.current.muted = false;
              }
            }}
            aria-label={t("controls.volume")}
            className="w-16 accent-[#6d4aff] sm:w-24"
          />
          <select
            value={speed}
            onChange={(event) => {
              const rate = Number(event.target.value);
              setSpeed(rate);
              if (video.current) video.current.playbackRate = rate;
            }}
            aria-label={t("controls.speed")}
            className="rounded-full bg-[#242033] px-2 py-1 outline-none"
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
              <option key={rate} value={rate}>
                {rate}×
              </option>
            ))}
          </select>
          <select
            value={subtitle}
            onChange={(event) => {
              setTrackUrl(null);
              setSubtitle(event.target.value);
            }}
            aria-label={t("controls.subtitles")}
            className="max-w-24 rounded-full bg-[#242033] px-2 py-1 outline-none sm:max-w-36"
          >
            <option value="off">{t("controls.subtitlesOff")}</option>
            {subtitles.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label} (
                {item.locale === UserLocale.Khmer
                  ? t("languages.km")
                  : t("languages.en")}
                )
              </option>
            ))}
          </select>
          {qualities.length > 0 && (
            <select
              value={quality}
              onChange={(event) => {
                const level = Number(event.target.value);
                setQuality(level);
                if (hls.current) hls.current.currentLevel = level;
              }}
              aria-label={t("controls.quality")}
              className="rounded-full bg-[#242033] px-2 py-1 outline-none"
            >
              <option value={-1}>{t("controls.auto")}</option>
              {qualities.map((item) => (
                <option key={item.index} value={item.index}>
                  {item.height}p
                </option>
              ))}
            </select>
          )}
          {nextEpisode && (
            <button
              type="button"
              onClick={nextEpisode}
              aria-label={t("controls.nextEpisode")}
              className="rounded-full px-2 py-1 hover:bg-white/15"
            >
              ⏭
            </button>
          )}
          {document.pictureInPictureEnabled && (
            <button
              type="button"
              onClick={() => {
                const element = video.current;
                if (element)
                  void (document.pictureInPictureElement
                    ? document.exitPictureInPicture()
                    : element.requestPictureInPicture());
              }}
              aria-label={t("controls.pictureInPicture")}
              className="rounded-full px-2 py-1 hover:bg-white/15"
            >
              ▣
            </button>
          )}
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={t("controls.fullscreen")}
            className="rounded-full px-2 py-1 hover:bg-white/15"
          >
            ⛶
          </button>
        </div>
      </div>
    </div>
  );
}
