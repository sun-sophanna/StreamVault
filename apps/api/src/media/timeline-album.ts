import { MediaImageKind } from "@streamvault/shared";

export interface AlbumCandidate {
  id: string;
  fileId: string | null;
  kind: "image" | "video";
  source: "main" | "trailer" | "gallery" | "backdrop" | "poster";
  episodeId?: string | null;
  externalUrl?: string;
}

interface AlbumTitle {
  id: string;
  mainVideoFileId?: string | null;
  mainEpisodeId?: string | null;
  trailerFileId: string | null;
  trailerUrl: string | null;
  backdropFileId: string | null;
  posterFileId: string | null;
}
interface GalleryCandidate {
  id: string;
  fileId: string;
  kind: MediaImageKind;
  sortOrder: number;
}

export function selectTimelineAlbum(title: AlbumTitle, gallery: GalleryCandidate[]): AlbumCandidate[] {
  const usable = gallery.filter((item) => item.kind === MediaImageKind.Video || item.kind === MediaImageKind.Screenshot);
  const byOrder = (a: GalleryCandidate, b: GalleryCandidate) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id);
  const result: AlbumCandidate[] = [];
  if (title.mainVideoFileId) result.push({
    id: `main-${title.id}`, fileId: title.mainVideoFileId, kind: "video", source: "main",
    episodeId: title.mainEpisodeId ?? null,
  });
  if (title.trailerFileId || title.trailerUrl) result.push({
    id: `trailer-${title.id}`, fileId: title.trailerFileId, kind: "video", source: "trailer",
    ...(title.trailerFileId ? {} : { externalUrl: title.trailerUrl! }),
  });
  for (const item of usable.filter((row) => row.kind === MediaImageKind.Video).sort(byOrder))
    result.push({ id: item.id, fileId: item.fileId, kind: "video", source: "gallery" });
  for (const item of usable.filter((row) => row.kind === MediaImageKind.Screenshot).sort(byOrder))
    result.push({ id: item.id, fileId: item.fileId, kind: "image", source: "gallery" });
  if (usable.length < 3) {
    if (title.backdropFileId && !result.some((item) => item.fileId === title.backdropFileId))
      result.push({ id: `backdrop-${title.id}`, fileId: title.backdropFileId, kind: "image", source: "backdrop" });
    if (title.posterFileId && !result.some((item) => item.fileId === title.posterFileId))
      result.push({ id: `poster-${title.id}`, fileId: title.posterFileId, kind: "image", source: "poster" });
  }
  return result.slice(0, 10);
}
