import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { albumsApi } from "./albumsApi";

export const useAdminAlbums = (q: string, status: string, page: number) =>
  useQuery({
    queryKey: ["admin-albums", q, status, page],
    queryFn: () => albumsApi.adminAlbums({ q, status, page }),
  });
export const useAdminModels = (q = "", status = "") =>
  useQuery({
    queryKey: ["admin-album-models", q, status],
    queryFn: () =>
      albumsApi.adminModels({ q, status: status || undefined, limit: 100 }),
    refetchInterval: (query) => query.state.data?.items.some((item) => item.telegramSyncStatus === "pending") ? 3000 : false,
  });
export const useAdminCategories = (q = "", status = "") =>
  useQuery({
    queryKey: ["admin-album-categories", q, status],
    queryFn: () =>
      albumsApi.adminCategories({ q, status: status || undefined, limit: 100 }),
  });
export const useTelegramModelFolders = (enabled: boolean) =>
  useQuery({
    queryKey: ["admin-album-telegram-folders"],
    queryFn: albumsApi.telegramModelFolders,
    enabled,
    staleTime: 60_000,
  });
export const useAdminAlbum = (id?: string) =>
  useQuery({
    queryKey: ["admin-album", id],
    queryFn: () => albumsApi.album(id!),
    enabled: !!id,
    refetchInterval: (query) =>
      query.state.data?.telegramSyncStatus === "pending" || query.state.data?.uploads?.some(
        (upload) => upload.status === "receiving" || upload.status === "queued",
      )
        ? 3000
        : false,
  });
export const useTelegramSyncJob = (jobId: string | null) =>
  useQuery({
    queryKey: ["album-telegram-job", jobId],
    queryFn: () => albumsApi.telegramJob(jobId!),
    enabled: !!jobId,
    refetchInterval: (query) => ["completed", "failed"].includes(query.state.data?.status ?? "") ? false : 2500,
  });
export const usePublicAlbums = (params: {
  category?: string;
  model?: string;
  lang: string;
}) =>
  useInfiniteQuery({
    queryKey: ["albums", params],
    initialPageParam: "",
    queryFn: ({ pageParam }) =>
      albumsApi.publicAlbums({
        ...params,
        cursor: pageParam || undefined,
        limit: 10,
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
export const usePublicAlbum = (slug: string, lang: string) =>
  useQuery({
    queryKey: ["album", slug, lang],
    queryFn: () => albumsApi.publicAlbum(slug, lang),
  });
export const usePublicAlbumItems = (slug: string, type: string, lang: string, enabled = true) =>
  useInfiniteQuery({
    queryKey: ["album-items", slug, type, lang],
    enabled,
    initialPageParam: "",
    queryFn: ({ pageParam }) =>
      albumsApi.publicItems(slug, {
        cursor: pageParam || undefined,
        type: type === "all" ? undefined : type,
        limit: 30,
        lang,
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
export const usePublicModels = (lang: string) =>
  useQuery({
    queryKey: ["models", lang],
    queryFn: () => albumsApi.publicModels(lang),
  });
export const usePublicModelsPage = (params: {
  lang: string;
  q?: string;
  category?: string;
}) =>
  useInfiniteQuery({
    queryKey: ["models-page", params],
    initialPageParam: "",
    queryFn: ({ pageParam }) =>
      albumsApi.publicModelsPage({
        ...params,
        cursor: pageParam || undefined,
        limit: 24,
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
export const usePublicModel = (slug: string, lang: string) =>
  useQuery({
    queryKey: ["model", slug, lang],
    queryFn: () => albumsApi.publicModel(slug, lang),
  });
export const usePublicModelItems = (
  slug: string,
  type: "image" | "video",
  lang: string,
  enabled: boolean,
) =>
  useInfiniteQuery({
    queryKey: ["model-items", slug, type, lang],
    enabled,
    initialPageParam: "",
    queryFn: ({ pageParam }) =>
      albumsApi.publicModelItems(slug, {
        cursor: pageParam || undefined,
        type,
        limit: 30,
        lang,
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
export const usePublicCategories = (lang: string) =>
  useQuery({
    queryKey: ["album-categories", lang],
    queryFn: () => albumsApi.publicCategories(lang),
  });
