import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mediaApi } from "./mediaApi";

const mediaKey = ["admin-media"] as const;
const genreKey = ["admin-genres"] as const;
const subtitleKey = ["admin-subtitles"] as const;
const refresh = (client: ReturnType<typeof useQueryClient>) => {
  void client.invalidateQueries({ queryKey: mediaKey });
  void client.invalidateQueries({ queryKey: genreKey });
  void client.invalidateQueries({ queryKey: subtitleKey });
};
const useAction = <TInput, TOutput>(
  mutationFn: (input: TInput) => Promise<TOutput>,
) => {
  const client = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => refresh(client) });
};

export const useAdminMedia = (enabled = true) =>
  useQuery({ queryKey: mediaKey, queryFn: mediaApi.list, enabled });
export const useAdminMediaDetail = (id: string | null) =>
  useQuery({
    queryKey: [...mediaKey, id],
    queryFn: () => mediaApi.detail(id!),
    enabled: Boolean(id),
  });
export const useMediaSlugCheck = (slug: string, excludeId: string | null) =>
  useQuery({
    queryKey: ["admin-media-slug", slug, excludeId],
    queryFn: () => mediaApi.slugCheck(slug, excludeId),
    enabled: /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug),
  });
export const useTmdbConfig = () => useQuery({ queryKey: ["tmdb-config"], queryFn: mediaApi.tmdbConfig });
export const useTmdbSearch = (title: string, year: number | undefined, type: "movie" | "tv", enabled: boolean) =>
  useQuery({ queryKey: ["tmdb-search", title, year, type], queryFn: () => mediaApi.tmdbSearch({ title, year, type }), enabled: enabled && Boolean(title) });
export const useCreateMedia = () => useAction(mediaApi.create);
export const useUpdateMedia = () => useAction(mediaApi.update);
export const useDeleteMedia = () => useAction(mediaApi.remove);
export const usePublishMedia = () => useAction(mediaApi.publish);
export const useSetMediaTranslation = () => useAction(mediaApi.setTranslation);
export const useDeleteMediaTranslation = () =>
  useAction(mediaApi.removeTranslation);
export const useSetMediaGenres = () => useAction(mediaApi.setGenres);

export const useAdminGenres = () =>
  useQuery({ queryKey: genreKey, queryFn: mediaApi.genres });
export const useAdminGenre = (id: string | null) =>
  useQuery({
    queryKey: [...genreKey, id],
    queryFn: () => mediaApi.genre(id!),
    enabled: Boolean(id),
  });
export const useCreateGenre = () => useAction(mediaApi.createGenre);
export const useUpdateGenre = () => useAction(mediaApi.updateGenre);
export const useDeleteGenre = () => useAction(mediaApi.removeGenre);
export const useSetGenreTranslation = () =>
  useAction(mediaApi.setGenreTranslation);
export const useDeleteGenreTranslation = () =>
  useAction(mediaApi.removeGenreTranslation);

export const useAdminSeasons = (mediaId: string | null) =>
  useQuery({
    queryKey: [...mediaKey, mediaId, "seasons"],
    queryFn: () => mediaApi.seasons(mediaId!),
    enabled: Boolean(mediaId),
  });
export const useCreateSeason = () => useAction(mediaApi.createSeason);
export const useUpdateSeason = () => useAction(mediaApi.updateSeason);
export const useDeleteSeason = () => useAction(mediaApi.removeSeason);
export const useAdminEpisodes = (seasonId: string | null) =>
  useQuery({
    queryKey: [...mediaKey, "seasons", seasonId, "episodes"],
    queryFn: () => mediaApi.episodes(seasonId!),
    enabled: Boolean(seasonId),
  });
export const useAdminEpisode = (id: string | null) =>
  useQuery({
    queryKey: [...mediaKey, "episodes", id],
    queryFn: () => mediaApi.episode(id!),
    enabled: Boolean(id),
  });
export const useCreateEpisode = () => useAction(mediaApi.createEpisode);
export const useUpdateEpisode = () => useAction(mediaApi.updateEpisode);
export const useDeleteEpisode = () => useAction(mediaApi.removeEpisode);
export const useSetEpisodeTranslation = () =>
  useAction(mediaApi.setEpisodeTranslation);
export const useDeleteEpisodeTranslation = () =>
  useAction(mediaApi.removeEpisodeTranslation);

export const useAdminSubtitles = () =>
  useQuery({ queryKey: subtitleKey, queryFn: mediaApi.subtitles });
export const useCreateSubtitle = () => useAction(mediaApi.createSubtitle);
export const useUpdateSubtitle = () => useAction(mediaApi.updateSubtitle);
export const useDeleteSubtitle = () => useAction(mediaApi.removeSubtitle);
