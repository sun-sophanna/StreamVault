import { MediaType, UserLocale } from "@streamvault/shared";
import { api } from "../../../lib/apiClient";

export interface TimelineAlbumItem {
  id: string; fileId: string; kind: "image" | "video"; source: "main" | "trailer" | "gallery" | "backdrop" | "poster"; episodeId?: string | null; thumbnailUrl: string | null;
  previewUrl: string | null; blurhash: string | null; width: number | null; height: number | null;
  durationSec: number | null; caption: string;
}
export interface TimelineEntry {
  id: string; slug: string; type: MediaType; title: string; description: string;
  year: number | null; ageRating: string | null; rating: string | null; qualityBadges: string[];
  publishedAt: string; posterUrl: string | null; posterBlurhash: string | null;
  backdropUrl: string | null; backdropBlurhash: string | null;
  genres: Array<{ id: string; slug: string; parentId: string | null; name: string }>;
  album: TimelineAlbumItem[];
}
export interface TimelineCategories {
  all: number; movies: number; series: number;
  genres: Array<{ id: string; slug: string; parentId: string | null; name: string; count: number }>;
  collections: Array<{ id: string; slug: string; name: string; count: number }>;
}
export interface TimelineParams {
  lang: UserLocale; type?: MediaType; genreId?: string; subgenreId?: string; collectionId?: string;
}
export const timelineApi = {
  page: async (params: TimelineParams, cursor?: string, latest = false) => (await api.get<{ items: TimelineEntry[]; nextCursor: string | null }>("/catalog/timeline", { params: { ...params, cursor, latest: latest ? "true" : undefined, limit: 10 } })).data,
  categories: async (lang: UserLocale) => (await api.get<TimelineCategories>("/catalog/timeline/categories", { params: { lang } })).data,
};
