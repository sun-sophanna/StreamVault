import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { UserLocale } from "@streamvault/shared";
import { catalogApi, type BrowseParams } from "./catalogApi";

export const useCatalogHome = (lang: UserLocale, userId: string | null) =>
  useQuery({
    queryKey: ["catalog-home", lang, userId],
    queryFn: () => catalogApi.home(lang),
  });
export const useCatalogCollection = (ids: string[], lang: UserLocale) =>
  useQuery({
    queryKey: ["catalog-collection", ids, lang],
    queryFn: () => catalogApi.collection(ids, lang),
    enabled: ids.length > 0,
  });
export const useCatalogCollectionBySlug = (
  slug: string | null,
  lang: UserLocale,
) =>
  useQuery({
    queryKey: ["catalog-collection-slug", slug, lang],
    queryFn: () => catalogApi.collectionBySlug(slug!, lang),
    enabled: Boolean(slug),
  });
export const useCatalogPages = (params: BrowseParams) =>
  useInfiniteQuery({
    queryKey: ["catalog-pages", params],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => catalogApi.page({ ...params, page: pageParam }),
    getNextPageParam: (last) =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
  });
export const useCatalogDetail = (slug: string, lang: UserLocale) =>
  useQuery({
    queryKey: ["catalog-detail", slug, lang],
    queryFn: () => catalogApi.detail(slug, lang),
    enabled: Boolean(slug),
  });
export const useCatalogEpisodes = (
  slug: string,
  lang: UserLocale,
  enabled: boolean,
) =>
  useQuery({
    queryKey: ["catalog-episodes", slug, lang],
    queryFn: () => catalogApi.episodes(slug, lang),
    enabled: Boolean(slug) && enabled,
  });
export const useCatalogGenres = (lang: UserLocale) =>
  useQuery({
    queryKey: ["catalog-genres", lang],
    queryFn: () => catalogApi.genres(lang),
  });
export const useFavorites = (lang: UserLocale, enabled: boolean) =>
  useQuery({
    queryKey: ["favorites", lang],
    queryFn: () => catalogApi.favorites(lang),
    enabled,
  });
export const useContinueWatching = (lang: UserLocale, enabled: boolean) =>
  useQuery({
    queryKey: ["continue-watching", lang],
    queryFn: () => catalogApi.continueWatching(lang),
    enabled,
  });
export const useToggleFavorite = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: catalogApi.toggleFavorite,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["favorites"] });
    },
  });
};
export const useSaveProgress = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: catalogApi.saveProgress,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["continue-watching"] });
      void client.invalidateQueries({ queryKey: ["catalog-home"] });
    },
  });
};
export const useStreamToken = () =>
  useMutation({ mutationFn: catalogApi.streamToken });
