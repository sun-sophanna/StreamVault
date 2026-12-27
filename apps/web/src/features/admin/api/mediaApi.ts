import type {
  AgeRating,
  MediaStatus,
  MediaType,
  PersonRole,
  UserLocale,
} from "@streamvault/shared";
import { api } from "../../../lib/apiClient";

export interface Translation {
  id: string;
  locale: UserLocale;
  title: string;
  description: string;
}
export interface Genre {
  id: string;
  slug: string;
  parentId?: string | null;
  sortOrder?: number;
  translations?: Array<{ id: string; locale: UserLocale; name: string }>;
}
export interface Episode {
  id: string;
  seasonId: string;
  number: number;
  fileId: string;
  durationSec: number | null;
  translations?: Translation[];
}
export interface Season {
  id: string;
  mediaId: string;
  number: number;
  episodes?: Episode[];
}
export interface Subtitle {
  id: string;
  mediaId: string | null;
  episodeId: string | null;
  fileId: string;
  locale: UserLocale;
  label: string;
}
export interface Media {
  id: string;
  type: MediaType;
  slug: string;
  year: number | null;
  rating: string | null;
  posterFileId: string | null;
  backdropFileId: string | null;
  trailerFileId?: string | null;
  trailerUrl?: string | null;
  fileId: string | null;
  isPublished: boolean;
  originalTitle?: string | null;
  releaseDate?: string | null;
  runtimeMinutes?: number | null;
  ageRating?: AgeRating | null;
  status?: MediaStatus;
  publishAt?: string | null;
  country?: string | null;
  originalLanguage?: string | null;
  audioLanguages?: string[];
  subtitleLanguages?: string[];
  studio?: string | null;
  qualityBadges?: string[];
  tmdbId?: string | null;
  createdAt: string;
  genres: Genre[];
  translations: Translation[];
  seasons?: Season[];
  subtitles?: Subtitle[];
  tags?: Array<{ id: string; slug: string }>;
  people?: Array<{
    personId: string;
    role: PersonRole;
    characterName: string;
    sortOrder: number;
  }>;
}
export interface MediaInput {
  type: MediaType;
  slug: string;
  year?: number | null;
  rating?: number | null;
  posterFileId?: string | null;
  backdropFileId?: string | null;
  fileId?: string | null;
  originalTitle?: string | null;
  releaseDate?: string | null;
  runtimeMinutes?: number | null;
  ageRating?: AgeRating | null;
  status?: MediaStatus;
  publishAt?: string | null;
  country?: string | null;
  originalLanguage?: string | null;
  audioLanguages?: string[];
  subtitleLanguages?: string[];
  studio?: string | null;
  qualityBadges?: string[];
  tmdbId?: string | null;
}
export interface TmdbMatch {
  id: number;
  title: string;
  originalTitle: string;
  description: string;
  releaseDate: string;
  runtimeMinutes?: number | null;
  genreNames?: string[];
  posterUrl: string | null;
  backdropUrl: string | null;
}
export interface EpisodeInput {
  number: number;
  fileId: string;
  durationSec?: number | null;
}
export interface SubtitleInput {
  mediaId?: string;
  episodeId?: string;
  fileId: string;
  locale: UserLocale;
  label: string;
}

export const mediaApi = {
  tmdbConfig: async () => (await api.get<{ enabled: boolean }>("/admin/media/tmdb/config")).data,
  tmdbSearch: async (value: { title: string; year?: number; type: "movie" | "tv" }) =>
    (await api.get<TmdbMatch[]>("/admin/media/tmdb/search", { params: value })).data,
  tmdbDetails: async (id: number, type: "movie" | "tv") =>
    (await api.get<TmdbMatch>(`/admin/media/tmdb/${id}`, { params: { type } })).data,
  slugCheck: async (slug: string, excludeId?: string | null) =>
    (await api.get<{ available: boolean }>("/admin/media/slug-check", { params: { slug, excludeId: excludeId ?? undefined } })).data,
  list: async () => (await api.get<Media[]>("/admin/catalog/media")).data,
  detail: async (id: string) =>
    (await api.get<Media>(`/admin/catalog/media/${id}`)).data,
  create: async (value: MediaInput) =>
    (await api.post<Media>("/admin/catalog/media", value)).data,
  update: async ({ id, value }: { id: string; value: Partial<MediaInput> }) =>
    (await api.patch<Media>(`/admin/catalog/media/${id}`, value)).data,
  remove: async (id: string) => {
    await api.delete(`/admin/catalog/media/${id}`);
  },
  publish: async ({ id, isPublished }: { id: string; isPublished: boolean }) =>
    (
      await api.put<Media>(`/admin/catalog/media/${id}/publish`, {
        isPublished,
      })
    ).data,
  setTranslation: async ({
    mediaId,
    locale,
    title,
    description,
  }: {
    mediaId: string;
    locale: UserLocale;
    title: string;
    description: string;
  }) =>
    (
      await api.put<Translation>(
        `/admin/catalog/media/${mediaId}/translations/${locale}`,
        { title, description },
      )
    ).data,
  removeTranslation: async ({
    mediaId,
    locale,
  }: {
    mediaId: string;
    locale: UserLocale;
  }) => {
    await api.delete(`/admin/catalog/media/${mediaId}/translations/${locale}`);
  },
  setGenres: async ({
    mediaId,
    genreIds,
  }: {
    mediaId: string;
    genreIds: string[];
  }) =>
    (
      await api.put<Media>(`/admin/catalog/media/${mediaId}/genres`, {
        genreIds,
      })
    ).data,
  genres: async () => (await api.get<Genre[]>("/admin/catalog/genres")).data,
  genre: async (id: string) =>
    (await api.get<Genre>(`/admin/catalog/genres/${id}`)).data,
  createGenre: async (slug: string) =>
    (await api.post<Genre>("/admin/catalog/genres", { slug })).data,
  updateGenre: async ({ id, slug }: { id: string; slug: string }) =>
    (await api.patch<Genre>(`/admin/catalog/genres/${id}`, { slug })).data,
  removeGenre: async (id: string) => {
    await api.delete(`/admin/catalog/genres/${id}`);
  },
  setGenreTranslation: async ({
    genreId,
    locale,
    name,
  }: {
    genreId: string;
    locale: UserLocale;
    name: string;
  }) =>
    (
      await api.put(`/admin/catalog/genres/${genreId}/translations/${locale}`, {
        name,
      })
    ).data,
  removeGenreTranslation: async ({
    genreId,
    locale,
  }: {
    genreId: string;
    locale: UserLocale;
  }) => {
    await api.delete(`/admin/catalog/genres/${genreId}/translations/${locale}`);
  },
  seasons: async (mediaId: string) =>
    (await api.get<Season[]>(`/admin/catalog/media/${mediaId}/seasons`)).data,
  createSeason: async ({
    mediaId,
    number,
  }: {
    mediaId: string;
    number: number;
  }) =>
    (
      await api.post<Season>(`/admin/catalog/media/${mediaId}/seasons`, {
        number,
      })
    ).data,
  updateSeason: async ({ id, number }: { id: string; number: number }) =>
    (await api.patch<Season>(`/admin/catalog/seasons/${id}`, { number })).data,
  removeSeason: async (id: string) => {
    await api.delete(`/admin/catalog/seasons/${id}`);
  },
  episodes: async (seasonId: string) =>
    (await api.get<Episode[]>(`/admin/catalog/seasons/${seasonId}/episodes`))
      .data,
  episode: async (id: string) =>
    (await api.get<Episode>(`/admin/catalog/episodes/${id}`)).data,
  createEpisode: async ({
    seasonId,
    value,
  }: {
    seasonId: string;
    value: EpisodeInput;
  }) =>
    (
      await api.post<Episode>(
        `/admin/catalog/seasons/${seasonId}/episodes`,
        value,
      )
    ).data,
  updateEpisode: async ({
    id,
    value,
  }: {
    id: string;
    value: Partial<EpisodeInput>;
  }) => (await api.patch<Episode>(`/admin/catalog/episodes/${id}`, value)).data,
  removeEpisode: async (id: string) => {
    await api.delete(`/admin/catalog/episodes/${id}`);
  },
  setEpisodeTranslation: async ({
    episodeId,
    locale,
    title,
    description,
  }: {
    episodeId: string;
    locale: UserLocale;
    title: string;
    description: string;
  }) =>
    (
      await api.put<Translation>(
        `/admin/catalog/episodes/${episodeId}/translations/${locale}`,
        { title, description },
      )
    ).data,
  removeEpisodeTranslation: async ({
    episodeId,
    locale,
  }: {
    episodeId: string;
    locale: UserLocale;
  }) => {
    await api.delete(
      `/admin/catalog/episodes/${episodeId}/translations/${locale}`,
    );
  },
  subtitles: async () =>
    (await api.get<Subtitle[]>("/admin/catalog/subtitles")).data,
  createSubtitle: async (value: SubtitleInput) =>
    (await api.post<Subtitle>("/admin/catalog/subtitles", value)).data,
  updateSubtitle: async ({ id, value }: { id: string; value: SubtitleInput }) =>
    (await api.put<Subtitle>(`/admin/catalog/subtitles/${id}`, value)).data,
  removeSubtitle: async (id: string) => {
    await api.delete(`/admin/catalog/subtitles/${id}`);
  },
};
