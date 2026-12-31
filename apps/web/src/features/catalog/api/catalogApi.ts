import {
  AgeRating,
  MediaType,
  QualityBadge,
  UserLocale,
} from "@streamvault/shared";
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
  originalTitle?: string | null;
  runtimeMinutes?: number | null;
  country?: string | null;
  originalLanguage?: string | null;
  audioLanguages?: string[];
  subtitleLanguages?: string[];
  qualityBadges?: QualityBadge[];
  ageRating?: AgeRating | null;
  trailerUrl?: string | null;
  trailerFileId?: string | null;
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
  gallery: Array<{
    id: string;
    fileId: string;
    kind: string;
    caption: string;
    sortOrder: number;
  }>;
  people: Array<{
    person: { id: string; name: string; photoFileId: string | null };
    role: string;
    characterName: string | null;
  }>;
  tags: Array<{ id: string; slug: string; name: string }>;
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
  gallery?: CatalogDetail["gallery"];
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
export interface CatalogSearchParams {
  lang: UserLocale;
  q?: string;
  type?: MediaType;
  genreIds?: string[];
  subgenreIds?: string[];
  tagIds?: string[];
  yearFrom?: number;
  yearTo?: number;
  ratingMin?: number;
  country?: string;
  language?: string;
  audioLanguage?: string;
  subtitleLanguage?: string;
  quality?: QualityBadge;
  ageRating?: AgeRating;
  sort?: "relevance" | "newest" | "rating" | "popular" | "title";
  limit?: number;
}
export interface CatalogFacet {
  count: number;
  id?: string;
  slug?: string;
  year?: number;
  country?: string;
  quality?: string;
}
export interface CatalogSearchPage extends CatalogPage {
  facets: {
    genres: CatalogFacet[];
    years: CatalogFacet[];
    countries: CatalogFacet[];
    qualities: CatalogFacet[];
  };
}
export interface CatalogGenreNode extends CatalogGenre {
  parentId: string | null;
  count: number;
  subgenres: CatalogGenreNode[];
}
export interface CatalogSuggestion {
  kind: "title" | "person";
  id: string;
  slug: string | null;
  label: string;
}
export interface CatalogSearchHistory {
  query: string;
  createdAt: string;
}
export interface ProgressInput {
  mediaId: string;
  episodeId?: string | null;
  positionSec: number;
}

export const catalogApi = {
  search: async (params: CatalogSearchParams & { page: number }) =>
    (
      await api.get<CatalogSearchPage>("/catalog/search", {
        params: {
          ...params,
          genreIds: params.genreIds?.join(","),
          subgenreIds: params.subgenreIds?.join(","),
          tagIds: params.tagIds?.join(","),
        },
      })
    ).data,
  suggest: async (q: string, lang: UserLocale) =>
    (
      await api.get<CatalogSuggestion[]>("/catalog/suggest", {
        params: { q, lang },
      })
    ).data,
  searchHistory: async () =>
    (await api.get<CatalogSearchHistory[]>("/catalog/search/history")).data,
  clearSearchHistory: async () =>
    (await api.delete<void>("/catalog/search/history")).data,
  trendingSearches: async () =>
    (
      await api.get<Array<{ query: string; count: number }>>(
        "/catalog/search/trending",
      )
    ).data,
  genreTree: async (lang: UserLocale) =>
    (
      await api.get<CatalogGenreNode[]>("/catalog/genres/tree", {
        params: { lang },
      })
    ).data,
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
        vttUrl?: string;
      }>(`/stream/${fileId}/token`)
    ).data,
};
