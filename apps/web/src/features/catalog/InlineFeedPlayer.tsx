import { MediaType } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { VideoPlayer } from "../player/VideoPlayer";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { useCatalogDetail, useCatalogEpisodes, useContinueWatching } from "./api/hooks";
import type { TimelineAlbumItem, TimelineEntry } from "./api/timelineApi";
import { catalogLanguage, streamUrl } from "./catalogUtils";

export function InlineFeedPlayer({ entry, item, close }: { entry: TimelineEntry; item: TimelineAlbumItem; close: () => void }) {
  const { t, i18n } = useTranslation("feed");
  const lang = catalogLanguage(i18n.language);
  const { player } = useSiteSettings();
  const detail = useCatalogDetail(entry.slug, lang);
  const episodes = useCatalogEpisodes(entry.slug, lang, entry.type === MediaType.Series);
  const progress = useContinueWatching(lang, true);
  const episode = episodes.data?.flatMap((season) => season.episodes).find((row) => row.id === item.episodeId);
  const loading = detail.isPending || progress.isPending || (entry.type === MediaType.Series && episodes.isPending);
  const hasError = detail.isError || progress.isError || (entry.type === MediaType.Series && episodes.isError);
  const fileId = entry.type === MediaType.Series ? episode?.fileId : detail.data?.fileId;
  const resumeAt = progress.data?.find((row) => row.id === entry.id && row.episodeId === (item.episodeId ?? null))?.positionSec ?? 0;
  return <div className="min-w-0"><div className="mb-2 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{t("fullVideo")}</span><Button type="button" variant="ghost" size="sm" onClick={close} aria-label={t("closePlayer")}><X className="size-4" />{t("closePlayer")}</Button></div>
    {loading ? <Skeleton className="aspect-video w-full rounded-xl" /> : hasError ? <div role="alert" className="rounded-xl border p-4 text-sm">{t("error")} <Button type="button" variant="outline" size="sm" onClick={() => { void detail.refetch(); void episodes.refetch(); void progress.refetch(); }}>{t("retry")}</Button></div> : !fileId ? <p className="rounded-xl border p-4 text-sm">{t("noPreview")}</p> :
      <VideoPlayer key={`${fileId}:${item.episodeId ?? "movie"}`} fileId={fileId} mediaId={entry.id} episodeId={item.episodeId ?? undefined} title={episode?.title ?? detail.data?.title ?? entry.title} poster={entry.backdropUrl || entry.posterUrl ? streamUrl(entry.backdropUrl ?? entry.posterUrl!) : undefined} subtitles={episode?.subtitles ?? detail.data?.subtitles ?? []} resumeAt={resumeAt} autoplayNext={false} defaultQuality={player.defaultQuality} watermarkText={player.watermarkText} startMuted pauseWhenHidden />}
  </div>;
}
