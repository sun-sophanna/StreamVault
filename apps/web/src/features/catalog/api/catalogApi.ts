import { MediaType, UserLocale } from "@streamvault/shared";
import { api } from "../../../lib/apiClient";

export interface CatalogMedia {
  id: string;
  type: MediaType;
  slug: string;
  year: number | null;
  rating: number | null;
  posterFileId: string | null;
  backdropFileId: string | null;
  fileId: string | null;
  createdAt: string;
  title: string;
  description: string;
  locale: UserLocale | null;
}

export interface ContinueItem extends CatalogMedia {
  episodeId: string | null;
  positionSec: number;
  durationSec: number | null;
  updatedAt: string;
}

export interface CatalogHome {
  featured: CatalogMedia[];
  trending: CatalogMedia[];
  new: CatalogMedia[];
  continueWatching: ContinueItem[];
}

export interface CatalogPage {
  items: CatalogMedia[];
  total: number;
  page: number;
  limit: number;
}

export interface CatalogGenre {
  id: string;
  slug: string;
  name: string;
}
export interface CatalogCollection {
  id: string;
  slug: string;
  title: string;
  description: string;
  media: CatalogMedia[];
}
export interface CatalogSubtitle {
  id: string;
  fileId: string;
  locale: UserLocale;
  label: string;
}
export interface CatalogDetail extends CatalogMedia {
  genres: CatalogGenre[];
  subtitles: CatalogSubtitle[];
}
export interface CatalogEpisode {
  id: string;
  seasonId: string;
  number: number;
  fileId: string;
  durationSec: number | null;
  title: string;
  description: string;
  locale: UserLocale | null;
  subtitles: CatalogSubtitle[];
}
export interface CatalogSeason {
  id: string;
  mediaId: string;
  number: number;
  episodes: CatalogEpisode[];
}

export interface BrowseParams {
  lang: UserLocale;
  type?: MediaType;
  genre?: string;
  q?: string;
  limit?: number;
}
export interface ProgressInput {
  mediaId: string;
  episodeId?: string | null;
  positionSec: number;
}

export const catalogApi = {
  collectionBySlug: async (slug: string, lang: UserLocale) =>
    (
      await api.get<CatalogCollection>(
        `/catalog/collections/${encodeURIComponent(slug)}`,
        { params: { lang } },
      )
    ).data,
  collection: async (ids: string[], lang: UserLocale) =>
    (
      await api.get<CatalogMedia[]>("/catalog/collection", {
        params: { ids: ids.join(","), lang },
      })
    ).data,
  home: async (lang: UserLocale) =>
    (await api.get<CatalogHome>("/catalog/home", { params: { lang } })).data,
  page: async ({
    lang,
    type,
    genre,
    q,
    limit = 18,
    page,
  }: BrowseParams & { page: number }) =>
    (
      await api.get<CatalogPage>("/catalog/media", {
        params: {
          lang,
          type,
          genre: genre || undefined,
          q: q || undefined,
          page,
          limit,
        },
      })
    ).data,
  detail: async (slug: string, lang: UserLocale) =>
    (
      await api.get<CatalogDetail>(
        `/catalog/media/${encodeURIComponent(slug)}`,
        { params: { lang } },
      )
    ).data,
  episodes: async (slug: string, lang: UserLocale) =>
    (
      await api.get<CatalogSeason[]>(
        `/catalog/media/${encodeURIComponent(slug)}/episodes`,
        { params: { lang } },
      )
    ).data,
  genres: async (lang: UserLocale) =>
    (await api.get<CatalogGenre[]>("/catalog/genres", { params: { lang } }))
      .data,
  favorites: async (lang: UserLocale) =>
    (await api.get<CatalogMedia[]>("/favorites", { params: { lang } })).data,
  toggleFavorite: async (mediaId: string) =>
    (await api.post<{ isFavorite: boolean }>(`/favorites/${mediaId}/toggle`))
      .data,
  continueWatching: async (lang: UserLocale) =>
    (await api.get<ContinueItem[]>("/watch/continue", { params: { lang } }))
      .data,
  saveProgress: async (value: ProgressInput) =>
    (await api.put("/watch/progress", value)).data,
  streamToken: async (fileId: string) =>
    (
      await api.post<{
        token: string;
        expiresIn: number;
        url: string;
        hlsUrl?: string;
      }>(`/stream/${fileId}/token`)
    ).data,
};
