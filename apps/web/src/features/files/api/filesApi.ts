import type { AxiosProgressEvent } from "axios";
import { api } from "../../../lib/apiClient";

export const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024;
export const CHUNK_BYTES = 8 * 1024 * 1024;

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
}

export interface LibraryFile {
  id: string;
  name: string;
  size: string;
  mime: string;
  folderId: string | null;
  channelId: string | null;
  telegramMessageId: number | null;
  status: "uploading" | "processing" | "ready" | "failed";
  durationSec?: number | null;
  width?: number | null;
  height?: number | null;
  posterFileId?: string | null;
  thumbnailFileId?: string | null;
  createdAt: string;
}

export type PrefillSource = "fileName" | "videoMetadata" | "telegram" | "server";
export interface FileSuggestion<T> {
  value: T;
  source: PrefillSource;
  confidence: number;
}
export interface FilePrefill {
  status: "pending" | "ready";
  fileId: string;
  fields: Partial<{
    originalTitle: FileSuggestion<string>;
    title: FileSuggestion<string>;
    slug: FileSuggestion<string>;
    year: FileSuggestion<number>;
    releaseDate: FileSuggestion<string>;
    runtimeMinutes: FileSuggestion<number>;
    publishAt: FileSuggestion<string>;
    qualityBadge: FileSuggestion<string>;
    audioLanguages: FileSuggestion<string[]>;
    subtitleLanguages: FileSuggestion<string[]>;
    posterFileId: FileSuggestion<string>;
  }>;
}

export interface FilePage {
  items: LibraryFile[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface FilesParams {
  folderId: string | null;
  q: string;
  page: number;
  limit: number;
  sort: "createdAt:desc" | "name:asc" | "size:desc";
  all?: boolean;
  type?: "video" | "image" | "audio" | "application";
}

export interface UploadSession {
  id: string;
  name: string;
  size: number;
  mime: string;
  folderId: string | null;
  receivedBytes: number;
  status: "receiving" | "queued" | "complete" | "failed";
  fileId: string | null;
}

export const filesApi = {
  folders: async () =>
    (await api.get<Folder[]>("/folders", { params: { all: true } })).data,
  files: async ({ folderId, q, page, limit, sort, all, type }: FilesParams) =>
    (
      await api.get<FilePage>("/files", {
        params: {
          folderId: folderId ?? undefined,
          rootOnly: all || folderId ? undefined : true,
          q: q || undefined,
          type: type || undefined,
          page,
          limit,
          sort,
        },
      })
    ).data,
  file: async (id: string) => (await api.get<LibraryFile>(`/files/${id}`)).data,
  prefill: async (id: string) =>
    (await api.get<FilePrefill>(`/admin/files/${id}/prefill`)).data,
  createFolder: async (value: { name: string; parentId: string | null }) =>
    (await api.post<Folder>("/folders", value)).data,
  updateFolder: async ({
    id,
    ...value
  }: {
    id: string;
    name?: string;
    parentId?: string | null;
  }) => (await api.patch<Folder>(`/folders/${id}`, value)).data,
  deleteFolder: async (id: string) => {
    await api.delete(`/folders/${id}`);
  },
  updateFile: async ({
    id,
    ...value
  }: {
    id: string;
    name?: string;
    folderId?: string | null;
  }) => (await api.patch<LibraryFile>(`/files/${id}`, value)).data,
  deleteFile: async (id: string) => {
    await api.delete(`/files/${id}`);
  },
  bulkMove: async (value: { ids: string[]; folderId: string | null }) =>
    (await api.post<{ moved: number }>("/files/bulk/move", value)).data,
  bulkDelete: async (ids: string[]) =>
    (await api.post<{ deleted: number }>("/files/bulk/delete", { ids })).data,
  createUpload: async (value: {
    name: string;
    size: number;
    mime: string;
    folderId: string | null;
  }) => (await api.post<UploadSession>("/uploads", value)).data,
  uploadSession: async (id: string) =>
    (await api.get<UploadSession>(`/uploads/${id}`)).data,
  appendChunk: async ({
    id,
    chunk,
    start,
    total,
    signal,
    onProgress,
  }: {
    id: string;
    chunk: Blob;
    start: number;
    total: number;
    signal: AbortSignal;
    onProgress: (event: AxiosProgressEvent) => void;
  }) =>
    (
      await api.patch<UploadSession>(`/uploads/${id}`, chunk, {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Range": `bytes ${start}-${start + chunk.size - 1}/${total}`,
        },
        signal,
        timeout: 120000,
        onUploadProgress: onProgress,
      })
    ).data,
  completeUpload: async (id: string) =>
    (await api.post<LibraryFile>(`/uploads/${id}/complete`)).data,
  cancelUpload: async (id: string) => {
    await api.delete(`/uploads/${id}`);
  },
};
