import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { MediaType } from "@streamvault/shared";
import { motion, useReducedMotion } from "framer-motion";
import { MediaPlayer, MediaProvider } from "@vidstack/react";
import { DefaultVideoLayout, defaultLayoutIcons } from "@vidstack/react/player/layouts/default";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import { BookmarkCheck, BookmarkPlus, ChevronLeft, ChevronRight, Info, Link2, Play, X, ZoomIn, ZoomOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { decode } from "blurhash";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { Skeleton } from "../../components/ui/skeleton";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { useAuth } from "../auth/AuthProvider";
import { usePlatform } from "../../platform";
import { InlineFeedPlayer } from "./InlineFeedPlayer";
import { useFavorites, useToggleFavorite } from "./api/hooks";
import { catalogLanguage, streamUrl } from "./catalogUtils";
import { useTimeline, useTimelineCategories, useTimelineNewest } from "./api/timelineHooks";
import type { TimelineAlbumItem, TimelineEntry } from "./api/timelineApi";
import { albumLayout } from "./timelineLayout";

const blurCache = new Map<string, string>();
function blurBackground(hash: string | null): string | undefined {
  if (!hash) return undefined;
  if (blurCache.has(hash)) return `url(${blurCache.get(hash)})`;
  try { const pixels = decode(hash, 24, 24); const canvas = document.createElement("canvas"); canvas.width = 24; canvas.height = 24;
    const context = canvas.getContext("2d"); if (!context) return undefined;
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels), 24, 24), 0, 0);
    const url = canvas.toDataURL(); blurCache.set(hash, url); return `url(${url})`;
  } catch { return undefined; }
}

function dateGroup(value: string): "today" | "yesterday" | "thisWeek" | "earlier" {
  const day = new Date(value); const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (day.getTime() >= start) return "today";
  if (day.getTime() >= start - 86400000) return "yesterday";
  if (day.getTime() >= start - 604800000) return "thisWeek";
  return "earlier";
}
function relativeDate(value: string, locale: string): string {
  const days = Math.round((new Date(value).getTime() - Date.now()) / 86400000);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (Math.abs(days) < 7) return formatter.format(days, "day");
  if (Math.abs(days) < 30) return formatter.format(Math.round(days / 7), "week");
  return formatter.format(Math.round(days / 30), "month");
}
function Album({ entry, open }: { entry: TimelineEntry; open: (index: number) => void }) {
  const { t } = useTranslation("feed");
  const layout = albumLayout(entry.album.length);
  if (!layout.visible) return null;
  const grid = { single: "grid-cols-1 aspect-video", pair: "grid-cols-2 aspect-video", triple: "grid-cols-3 grid-rows-2 aspect-[16/10]", quad: "grid-cols-2 grid-rows-2 aspect-[16/10]", mosaic: "grid-cols-6 grid-rows-2 aspect-[16/10]" }[layout.kind];
  return <div className={`grid w-full gap-[3px] overflow-hidden rounded-[14px] bg-muted/50 ${grid}`}>
    {entry.album.slice(0, layout.visible).map((item, index) => {
      const tile = layout.kind === "triple" && index === 0 ? "col-span-2 row-span-2" : layout.kind === "mosaic" ? index < 2 ? "col-span-3" : "col-span-2" : "";
      const posterOnly = layout.kind === "single" && (item.source === "poster" || Boolean(item.fileId && entry.posterUrl?.includes(item.fileId)));
      return <button key={item.id} type="button" onClick={() => open(index)} aria-label={`${item.kind === "video" ? t("video") : t("photo")} ${index + 1}`}
        className={`group relative min-h-0 min-w-0 overflow-hidden bg-muted bg-cover focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-primary ${tile}`} style={{ backgroundImage: blurBackground(item.blurhash) }}>
        {item.thumbnailUrl ? <><img src={streamUrl(item.thumbnailUrl)} alt="" loading="lazy" className={`absolute inset-0 size-full ${posterOnly ? "scale-125 object-cover blur-xl brightness-50" : "object-cover transition-transform duration-300 group-hover:scale-[1.03]"}`} />{posterOnly && <img src={streamUrl(item.thumbnailUrl)} alt="" loading="lazy" className="absolute inset-0 size-full object-contain" />}</> : <span className="absolute inset-0 bg-gradient-to-br from-indigo-950 to-violet-800" />}
        {item.kind === "video" && <><span className="absolute inset-0 grid place-items-center"><span className="sv-feed-play-icon grid size-10 place-items-center rounded-full"><Play className="ml-0.5 size-5" fill="currentColor" /></span></span><span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] text-white">{item.source === "main" ? `${t("fullVideo")} · ` : item.source === "trailer" ? `${t("trailer")} · ` : ""}{item.durationSec ? `${Math.floor(item.durationSec / 60)}:${String(Math.floor(item.durationSec % 60)).padStart(2, "0")}` : t("video")}</span></>}
        {index === 4 && layout.hidden > 0 && <span className="absolute inset-0 grid place-items-center bg-black/55 text-3xl font-semibold text-white">+{layout.hidden}</span>}
      </button>;
    })}
  </div>;
}
function Lightbox({ entry, initial, close }: { entry: TimelineEntry; initial: number; close: () => void }) {
  const { t } = useTranslation("feed");
  const [index, setIndex] = useState(initial);
  const [zoomed, setZoomed] = useState(false);
  const startX = useRef<number | null>(null);
  useEffect(() => { setIndex(initial); setZoomed(false); }, [initial]);
  useEffect(() => { const key = (event: KeyboardEvent) => { if (event.key === "ArrowRight") setIndex((old) => Math.min(entry.album.length - 1, old + 1)); if (event.key === "ArrowLeft") setIndex((old) => Math.max(0, old - 1)); }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, [entry.album.length]);
  const item: TimelineAlbumItem | undefined = entry.album[index];
  return <Dialog open onOpenChange={(open) => { if (!open) close(); }}><DialogContent showCloseButton={false} className="!fixed !inset-0 !h-dvh !w-screen !max-w-none !translate-x-0 !translate-y-0 !rounded-none border-0 bg-black/95 p-3 text-white">
    <DialogTitle className="sr-only">{entry.title}</DialogTitle>
    <button type="button" onClick={close} aria-label={t("close")} className="absolute right-3 top-3 z-10 rounded-full bg-black/65 p-2"><X className="size-5" /></button>
    <div className="flex min-h-0 flex-1 items-center gap-1" onTouchStart={(event) => { startX.current = event.touches[0]?.clientX ?? null; }} onTouchEnd={(event) => { if (startX.current === null) return; const delta = (event.changedTouches[0]?.clientX ?? startX.current) - startX.current; if (Math.abs(delta) > 60) { setZoomed(false); setIndex((old) => Math.max(0, Math.min(entry.album.length - 1, old + (delta < 0 ? 1 : -1)))); } startX.current = null; }}>
      <Button type="button" variant="ghost" size="icon" aria-label={t("previous")} disabled={index === 0} onClick={() => setIndex(index - 1)}><ChevronLeft /></Button>
      <div className="grid min-h-0 min-w-0 flex-1 place-items-center">{item?.kind === "video" && item.previewUrl ? <MediaPlayer key={item.id} title={entry.title} src={streamUrl(item.previewUrl)} playsInline muted className="max-h-[80dvh] w-full max-w-full"><MediaProvider /><DefaultVideoLayout icons={defaultLayoutIcons} /></MediaPlayer> : item?.previewUrl ? <button type="button" onClick={() => setZoomed(!zoomed)} aria-label={t(zoomed ? "zoomOut" : "zoomIn")} className="relative grid max-h-[80dvh] w-full place-items-center overflow-auto"><img src={streamUrl(item.previewUrl)} alt={item.caption || entry.title} className={`max-h-[78dvh] max-w-full object-contain transition-transform ${zoomed ? "scale-150 cursor-zoom-out" : "cursor-zoom-in"}`} />{zoomed ? <ZoomOut className="absolute bottom-2 right-2 size-5" /> : <ZoomIn className="absolute bottom-2 right-2 size-5" />}</button> : <p>{t("noPreview")}</p>}</div>
      <Button type="button" variant="ghost" size="icon" aria-label={t("next")} disabled={index >= entry.album.length - 1} onClick={() => setIndex(index + 1)}><ChevronRight /></Button>
    </div><p className="text-center text-sm leading-[1.6]">{item?.caption || entry.title} · {index + 1}/{entry.album.length}</p>
  </DialogContent></Dialog>;
}
function EntryCard({ entry, selectGenre, activeVideo, setActiveVideo, isFavorite, favoritesLoading }: { entry: TimelineEntry; selectGenre: (slug: string) => void; activeVideo: boolean; setActiveVideo: (id: string | null) => void; isFavorite: boolean; favoritesLoading: boolean }) {
  const { t, i18n } = useTranslation("feed");
  const { user } = useAuth();
  const platform = usePlatform();
  const navigate = useNavigate();
  const location = useLocation();
  const toggleFavorite = useToggleFavorite();
  const [favoriteOverride, setFavoriteOverride] = useState<boolean | null>(null);
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const [view, setView] = useState<number | null>(null);
  const url = `${window.location.origin}/title/${encodeURIComponent(entry.slug)}`;
  const mainIndex = entry.album.findIndex((item) => item.source === "main");
  const mainItem = entry.album[mainIndex];
  const saved = favoriteOverride ?? isFavorite;
  useEffect(() => setFavoriteOverride(null), [isFavorite]);
  const toggleList = () => {
    if (!user) { void navigate("/login", { state: { from: location.pathname + location.search } }); return; }
    platform.haptic("selection");
    setFavoriteOverride(!saved);
    toggleFavorite.mutate(entry.id, {
      onSuccess: ({ isFavorite: next }) => { setFavoriteOverride(next); toast.success(t(next ? "addedToList" : "removedFromList")); },
      onError: () => { setFavoriteOverride(null); toast.error(t("listError")); },
    });
  };
  const open = (index: number) => {
    if (entry.album[index]?.source !== "main") { setView(index); return; }
    if (!user) { void navigate("/login", { state: { from: location.pathname + location.search } }); return; }
    setActiveVideo(entry.id);
  };
  return <motion.article initial={reduceMotion ? false : { opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.25 }} className="overflow-hidden rounded-[20px] border border-[var(--sv-border)] bg-[var(--sv-surface)] p-[14px] shadow-[var(--sv-shadow-card)]">
    <div className="flex gap-3"><Link to={`/title/${entry.slug}`} className="h-[58px] w-10 shrink-0 overflow-hidden rounded-lg bg-muted bg-cover" style={{ backgroundImage: blurBackground(entry.posterBlurhash) }}>{entry.posterUrl && <img src={streamUrl(entry.posterUrl)} alt="" loading="lazy" className="size-full object-cover" />}</Link>
      <div className="min-w-0 flex-1"><Link to={`/title/${entry.slug}`} className="line-clamp-2 text-base font-bold leading-[1.6] hover:text-[#6d4aff]">{entry.title}</Link><div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground"><span>{entry.year}</span><span aria-hidden="true">·</span><span>{t(entry.type === MediaType.Movie ? "movies" : "series")}</span>{entry.qualityBadges[0] && <span className="sv-feed-quality rounded px-1.5 py-0.5 text-[10px] font-bold">{entry.qualityBadges[0]}</span>}<span aria-hidden="true">·</span><time dateTime={entry.publishedAt} title={new Date(entry.publishedAt).toLocaleString(i18n.language)}>{relativeDate(entry.publishedAt, i18n.language)}</time></div></div>
      <Button type="button" variant="ghost" size="icon-sm" className={`shrink-0 rounded-full ${saved ? "text-[#6d4aff]" : "text-muted-foreground"}`} onClick={toggleList} disabled={toggleFavorite.isPending || (Boolean(user) && favoritesLoading)} aria-label={t(saved ? "removeFromList" : "addToList")} title={t(saved ? "removeFromList" : "addToList")} aria-pressed={saved}>{saved ? <BookmarkCheck className="size-5" /> : <BookmarkPlus className="size-5" />}</Button></div>
    {entry.description && <div className="mt-3 text-sm leading-[1.6] text-foreground/85"><p className={expanded ? "whitespace-pre-line" : "line-clamp-3 whitespace-pre-line"}>{entry.description}</p>{entry.description.length > 180 && <button type="button" className="mt-1 font-semibold text-[#6d4aff]" onClick={() => setExpanded(!expanded)}>{t(expanded ? "showLess" : "showMore")}</button>}</div>}
    {entry.album.length > 0 && <div className="mt-3">{activeVideo && mainItem ? <InlineFeedPlayer entry={entry} item={mainItem} close={() => setActiveVideo(null)} /> : <Album entry={entry} open={open} />}</div>}
    {entry.genres.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{entry.genres.map((genre) => <button key={genre.id} type="button" onClick={() => selectGenre(genre.slug)} className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-200 dark:bg-[#6d4aff]/15 dark:text-violet-300 dark:hover:bg-[#6d4aff]/25">{genre.name}</button>)}</div>}
    <div className="mt-3 flex gap-2">{mainIndex >= 0 ? <Button className="sv-feed-watch min-w-0 flex-1 rounded-full font-semibold" size="sm" onClick={() => open(mainIndex)}><Play className="size-4" fill="currentColor" />{t("watchNow")}</Button> : <Button className="sv-feed-watch min-w-0 flex-1 rounded-full font-semibold" size="sm" render={<Link to={`/watch/${entry.slug}`} />}><Play className="size-4" fill="currentColor" />{t("watchNow")}</Button>}<Button className="shrink-0 rounded-full" size="sm" variant="outline" render={<Link to={`/title/${entry.slug}`} />}><Info className="size-4" />{t("info")}</Button><Button className="shrink-0 rounded-full" size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(url).then(() => toast.success(t("copied")))}><Link2 className="size-4" />{t("link")}</Button></div>
    {view !== null && <Lightbox entry={entry} initial={view} close={() => setView(null)} />}
  </motion.article>;
}
export function TimelinePage() {
  const { t, i18n } = useTranslation("feed");
  const settings = useSiteSettings().feed;
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const lang = catalogLanguage(i18n.language);
  const { user } = useAuth();
  const favorites = useFavorites(lang, user?.id ?? null);
  const favoriteIds = new Set(favorites.data?.map((item) => item.id) ?? []);
  const categories = useTimelineCategories(lang, settings.enabled);
  const genre = categories.data?.genres.find((item) => item.slug === params.get("genre"));
  const collection = categories.data?.collections.find((item) => item.slug === params.get("collection"));
  const type = params.get("type") === MediaType.Movie ? MediaType.Movie : params.get("type") === MediaType.Series ? MediaType.Series : undefined;
  const filter = { lang, type, genreId: genre?.parentId ? undefined : genre?.id, subgenreId: genre?.parentId ? genre.id : undefined, collectionId: collection?.id };
  const timeline = useTimeline(filter, settings.enabled && !!categories.data);
  const newest = useTimelineNewest(filter, settings.enabled && !!timeline.data && !!categories.data);
  const items = timeline.data?.pages.flatMap((page) => page.items) ?? [];
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => { const node = sentinel.current; if (!node) return; const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting && timeline.hasNextPage && !timeline.isFetchingNextPage) void timeline.fetchNextPage(); }, { rootMargin: "500px" }); observer.observe(node); return () => observer.disconnect(); }, [timeline]);
  const change = (key: "type" | "genre" | "collection", value?: string) => { const next = new URLSearchParams(params); next.delete("type"); next.delete("genre"); next.delete("collection"); if (value) next.set(key, value); setParams(next); };
  const newestTime = newest.data?.items[0]?.publishedAt;
  const loadedLatestTime = items.reduce<string | null>((latest, item) => !latest || item.publishedAt > latest ? item.publishedAt : latest, null);
  const newer = !!newestTime && !!loadedLatestTime && newestTime > loadedLatestTime;
  let lastGroup = "";
  if (!settings.enabled) return null;
  const chip = (active: boolean) => `shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-semibold leading-[1.6] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sv-accent)] ${active ? "border-[var(--sv-accent)] bg-[var(--sv-accent)] text-[var(--sv-on-accent)]" : "border-[var(--sv-border)] bg-[var(--sv-surface)] text-[var(--sv-text)] hover:border-[var(--sv-accent)]"}`;
  return <main className="min-h-screen px-4 pb-24 pt-6 text-[var(--sv-text)]"><div className="mx-auto max-w-[560px]"><h1 className="text-[26px] font-extrabold leading-[1.6]">{["New titles", "ថ្មីៗ"].includes(settings.title[lang]) ? t("title") : settings.title[lang] || t("title")}</h1><p className="mt-0.5 text-sm text-[var(--sv-muted)]">{t("subtitle")}</p>
    <div className="sv-timeline-chips sticky top-0 z-20 -mx-4 mb-5 mt-4 flex gap-2 overflow-x-auto border-b border-[var(--sv-border)] px-4 py-3 backdrop-blur" style={{ scrollbarWidth: "none" }} role="group" aria-label={t("categories")}>
      <button type="button" className={chip(!type && !genre && !collection)} onClick={() => change("type")}>{t("all")} · {categories.data?.all ?? 0}</button>
      <button type="button" className={chip(type === MediaType.Movie)} onClick={() => change("type", MediaType.Movie)}>{t("movies")} · {categories.data?.movies ?? 0}</button>
      <button type="button" className={chip(type === MediaType.Series)} onClick={() => change("type", MediaType.Series)}>{t("series")} · {categories.data?.series ?? 0}</button>
      {categories.data?.genres.filter((item) => !item.parentId).map((item) => <button key={item.id} type="button" className={chip(genre?.id === item.id)} onClick={() => change("genre", item.slug)}>{item.name} · {item.count}</button>)}
      {categories.data?.collections.map((item) => <button key={item.id} type="button" className={chip(collection?.id === item.id)} onClick={() => change("collection", item.slug)}>{item.name} · {item.count}</button>)}
    </div>
    {genre && <div className="mb-5 flex flex-wrap gap-2">{categories.data?.genres.filter((item) => item.parentId === (genre.parentId ?? genre.id)).map((item) => <button key={item.id} type="button" className={chip(genre.id === item.id)} onClick={() => change("genre", item.slug)}>{item.name}</button>)}</div>}
    {newer && <Button className="mb-5 w-full" onClick={() => { void timeline.refetch(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{t("newTitles")}</Button>}
    {timeline.isPending && <div className="space-y-4">{[0, 1, 2].map((value) => <div key={value} className="space-y-3 rounded-[20px] border border-[var(--sv-border)] bg-[var(--sv-surface)] p-[14px]"><div className="flex gap-3"><Skeleton className="h-[58px] w-10 rounded-lg" /><div className="flex-1 space-y-2"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-3 w-1/2" /></div></div><Skeleton className="h-10 w-full" /><Skeleton className="aspect-video w-full rounded-[14px]" /></div>)}</div>}
    {timeline.isError && <div role="alert" className="rounded-xl border p-6 text-center">{t("error")} <Button variant="outline" onClick={() => void timeline.refetch()}>{t("retry")}</Button></div>}
    {!timeline.isPending && !timeline.isError && !items.length && <div className="rounded-xl border p-8 text-center text-muted-foreground">{t("empty")}</div>}
    <div className="space-y-4">{items.map((entry) => { const group = dateGroup(entry.publishedAt); const separator = group !== lastGroup; lastGroup = group; return <div key={entry.id}>{separator && <div className="mb-3 flex items-center gap-3 text-xs font-medium text-zinc-500"><span className="h-px flex-1 bg-zinc-300 dark:bg-white/[0.1]" /><span>{t(group)}</span><span className="h-px flex-1 bg-zinc-300 dark:bg-white/[0.1]" /></div>}<EntryCard entry={entry} selectGenre={(slug) => change("genre", slug)} activeVideo={activeVideoId === entry.id} setActiveVideo={setActiveVideoId} isFavorite={favoriteIds.has(entry.id)} favoritesLoading={favorites.isPending} /></div>; })}</div>
    <div ref={sentinel} className="h-5" />{timeline.isFetchingNextPage && <Skeleton className="h-80 rounded-xl" />}{timeline.hasNextPage && <Button variant="outline" className="mt-3 w-full" onClick={() => void timeline.fetchNextPage()}>{t("loadMore")}</Button>}{!timeline.hasNextPage && items.length > 0 && <p className="py-6 text-center text-sm text-muted-foreground">{t("end")}</p>}
  </div></main>;
}
