import { api } from "../../lib/apiClient";

export type LocalText = { en: string; km: string };
export type AlbumStatus = "draft" | "scheduled" | "published" | "hidden";
export interface AlbumModel {
  id: string;
  slug: string;
  name: LocalText;
  bio: LocalText;
  avatarFileId: string | null;
  coverFileId: string | null;
  status: "draft" | "published";
  contentRating?: "general" | "mature";
  telegramChatId?: string | null;
  telegramSyncEnabled?: boolean;
  telegramSyncStatus?: "off" | "pending" | "synced" | "failed";
  telegramSyncError?: string | null;
  telegramCardMessageId?: number | null;
  telegramCoverMessageId?: number | null;
  telegramFolderId?: number | null;
  telegramArchive?: boolean;
}
export interface AlbumCategory {
  id: string;
  slug: string;
  name: LocalText;
  coverFileId: string | null;
  status: "draft" | "published";
}
export interface AlbumItem {
  id: string;
  fileId: string;
  kind: "image" | "video";
  sortOrder: number;
  caption: LocalText;
  thumbnailFileId: string | null;
  variant320FileId: string | null;
  variant720FileId: string | null;
  durationSec: number | null;
  deletedAt?: string | null;
}
export interface Album {
  id: string;
  slug: string;
  modelId: string;
  title: LocalText;
  description: LocalText;
  albumDate: string | null;
  rating: "general" | "mature";
  status: AlbumStatus;
  publishAt: string | null;
  coverFileId: string | null;
  rightsConfirmed?: boolean;
  telegramTopicId?: number | null;
  telegramSyncEnabled?: boolean;
  telegramSyncStatus?: "off" | "pending" | "synced" | "failed";
  telegramSyncError?: string | null;
  model?: AlbumModel | null;
  categoryIds?: string[];
  items?: AlbumItem[];
  uploads?: Array<{
    id: string;
    name: string;
    size: number;
    receivedBytes: number;
    status: string;
    fileId: string | null;
    duplicateFileId: string | null;
  }>;
}
export type AlbumInput = Pick<
  Album,
  | "slug"
  | "modelId"
  | "title"
  | "description"
  | "albumDate"
  | "rating"
  | "status"
  | "publishAt"
> & { categoryIds: string[]; rightsConfirmed?: boolean; telegramSyncEnabled?: boolean };
export type ModelInput = Pick<AlbumModel, "slug" | "name" | "bio" | "avatarFileId" | "coverFileId" | "status"> &
  { contentRating?: "general" | "mature"; telegramSyncEnabled?: boolean; telegramFolderId?: number | null; telegramArchive?: boolean };
export interface TelegramModelFolder { id: number; title: string; emoji: string | null }
export type CategoryInput = Omit<AlbumCategory, "id">;
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
export interface PublicAlbumItem {
  id: string;
  kind: "image" | "video";
  caption: string;
  thumbnailUrl: string | null;
  previewUrl: string;
  largeUrl?: string | null;
  originalUrl?: string | null;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  blurhash: string | null;
}
export interface PublicModel {
  id: string;
  slug: string;
  name: string;
  bio: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  albumCount: number;
  photoCount: number;
  videoCount: number;
}
export interface PublicModelItem extends PublicAlbumItem {
  albumSlug: string;
  albumTitle: string;
}
export interface PublicAlbum {
  id: string;
  slug: string;
  title: string;
  description: string;
  albumDate: string | null;
  rating: "general" | "mature";
  publishedAt: string;
  coverUrl: string | null;
  coverBlurhash: string | null;
  model: {
    id: string;
    slug: string;
    name: string;
    avatarUrl: string | null;
  } | null;
  categories: Array<{ id: string; slug: string; name: string }>;
  photoCount: number;
  videoCount: number;
  previewItems: PublicAlbumItem[];
}

const adminBase = "/admin/albums";
export const albumsApi = {
  adminAlbums: async (params: { q: string; status: string; page: number }) =>
    (await api.get<Page<Album>>(adminBase, {
      params: { ...params, q: params.q || undefined, status: params.status || undefined },
    })).data,
  adminModels: async (params?: {
    q?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) =>
    (await api.get<Page<AlbumModel>>(`${adminBase}/models`, { params })).data,
  adminCategories: async (params?: {
    q?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) =>
    (await api.get<Page<AlbumCategory>>(`${adminBase}/categories`, { params }))
      .data,
  album: async (id: string) =>
    (await api.get<Album>(`${adminBase}/${id}`)).data,
  saveAlbum: async (value: AlbumInput, id?: string) =>
    (
      await (id
        ? api.patch<Album>(`${adminBase}/${id}`, value)
        : api.post<Album>(adminBase, value))
    ).data,
  saveModel: async (value: ModelInput, id?: string) =>
    (
      await (id
        ? api.patch<AlbumModel>(`${adminBase}/models/${id}`, value)
        : api.post<AlbumModel>(`${adminBase}/models`, value))
    ).data,
  saveCategory: async (value: CategoryInput, id?: string) =>
    (
      await (id
        ? api.patch<AlbumCategory>(`${adminBase}/categories/${id}`, value)
        : api.post<AlbumCategory>(`${adminBase}/categories`, value))
    ).data,
  deleteAlbum: async (id: string) => api.delete(`${adminBase}/${id}`),
  deleteModel: async (id: string) => api.delete(`${adminBase}/models/${id}`),
  deleteCategory: async (id: string) =>
    api.delete(`${adminBase}/categories/${id}`),
  telegramModelFolders: async () =>
    (await api.get<TelegramModelFolder[]>(`${adminBase}/telegram/folders`)).data,
  addItems: async (id: string, fileIds: string[]) =>
    (
      await api.post<{ items: AlbumItem[]; duplicates: string[] }>(
        `${adminBase}/${id}/items`,
        { fileIds },
      )
    ).data,
  reorder: async (id: string, ids: string[]) =>
    (await api.patch(`${adminBase}/${id}/items/reorder`, { ids })).data,
  caption: async (id: string, itemId: string, caption: LocalText) =>
    (await api.patch(`${adminBase}/${id}/items/${itemId}/caption`, { caption }))
      .data,
  cover: async (id: string, itemId: string) =>
    (await api.post(`${adminBase}/${id}/items/${itemId}/cover`)).data,
  removeItem: async (id: string, itemId: string) =>
    (await api.delete<{ id: string; undo: boolean }>(`${adminBase}/${id}/items/${itemId}`)).data,
  undoItem: async (id: string, itemId: string) =>
    (await api.post(`${adminBase}/${id}/items/${itemId}/undo`)).data,
  createUpload: async (
    id: string,
    value: {
      name: string;
      size: number;
      mime: string;
      folderId: null;
      destinationChatId?: string;
      topicId?: number;
      keepOriginal: boolean;
      overrideDestination?: boolean;
    },
  ) =>
    (await api.post<{ id: string }>(`${adminBase}/${id}/uploads`, value)).data,
  syncModel: async (id: string, confirmMature = false) =>
    (await api.post<{ jobId: string }>(`${adminBase}/models/${id}/telegram/sync`, { confirmMature })).data,
  pullModel: async (id: string) =>
    (await api.post<{ jobs: Array<{ jobId: string }> }>(`${adminBase}/models/${id}/telegram/pull`)).data,
  syncAlbum: async (id: string, confirmMature = false) =>
    (await api.post<{ jobId: string }>(`${adminBase}/${id}/telegram/sync`, { confirmMature })).data,
  pullAlbum: async (id: string) =>
    (await api.post<{ jobId: string }>(`${adminBase}/${id}/telegram/pull`)).data,
  telegramJob: async (jobId: string) =>
    (await api.get<{ jobId: string; status: string; progress: number; result: { added?: number; skipped?: number; failed?: number } | null; error: string | null }>(`${adminBase}/telegram/jobs/${jobId}`)).data,
  publicAlbums: async (params: {
    cursor?: string;
    category?: string;
    model?: string;
    limit?: number;
    lang: string;
  }) =>
    (
      await api.get<{ items: PublicAlbum[]; nextCursor: string | null }>(
        "/albums",
        { params },
      )
    ).data,
  publicAlbum: async (slug: string, lang: string) =>
    (await api.get<PublicAlbum>(`/albums/${slug}`, { params: { lang } })).data,
  publicItems: async (
    slug: string,
    params: { cursor?: string; type?: string; limit?: number; lang: string },
  ) =>
    (
      await api.get<{ items: PublicAlbumItem[]; nextCursor: string | null }>(
        `/albums/${slug}/items`,
        { params },
      )
    ).data,
  publicModels: async (lang: string) =>
    (await api.get<PublicModel[]>("/models", { params: { lang } })).data,
  publicModelsPage: async (params: {
    lang: string;
    cursor?: string;
    q?: string;
    category?: string;
    limit?: number;
  }) =>
    (
      await api.get<{ items: PublicModel[]; nextCursor: string | null }>(
        "/models/page",
        { params },
      )
    ).data,
  publicModel: async (slug: string, lang: string) =>
    (await api.get<PublicModel>(`/models/${slug}`, { params: { lang } })).data,
  publicModelItems: async (
    slug: string,
    params: {
      cursor?: string;
      type: "image" | "video";
      limit?: number;
      lang: string;
    },
  ) =>
    (
      await api.get<{ items: PublicModelItem[]; nextCursor: string | null }>(
        `/models/${slug}/items`,
        { params },
      )
    ).data,
  publicCategories: async (lang: string) =>
    (
      await api.get<
        Array<{ id: string; slug: string; name: string; count: number }>
      >("/albums/categories", { params: { lang } })
    ).data,
};
