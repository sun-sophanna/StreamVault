import { api } from "../../../lib/apiClient";

export interface ScanItem {
  messageId: number;
  fileName: string;
  size: number;
  mime: string;
  type: "video" | "image";
  durationSec?: number;
  date: string;
  alreadyImported: boolean;
}
export interface ScanParams {
  source: string;
  type?: "video" | "image";
  minSize?: number;
  fromDate?: string;
  toDate?: string;
}
export interface ScanPage {
  items: ScanItem[];
  nextCursor: number | null;
}
export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
}
export interface LibraryFile {
  id: string;
  name: string;
  size: string;
  mime: string;
  source: "upload" | "forward" | "import";
  folderId: string | null;
  durationSec: number | null;
  createdAt: string;
}
export interface FilePage {
  items: LibraryFile[];
  total: number;
  page: number;
  pages: number;
}
export interface ImportProgress {
  processed: number;
  imported: number;
  skipped: number;
  total: number;
}
export interface ImportJob {
  id: string;
  status: string;
  progress: ImportProgress | number;
  result: ImportProgress | null;
}

export const importApi = {
  linkStatus: async () =>
    (
      await api.get<{ linked: boolean; linkedAt: string | null }>(
        "/telegram/link-status",
      )
    ).data,
  linkCode: async () =>
    (await api.post<{ code: string; expiresAt: string }>("/telegram/link-code"))
      .data,
  scan: async (params: ScanParams, cursor?: number) =>
    (
      await api.post<ScanPage>("/telegram/import/scan", {
        ...params,
        cursor,
        limit: 24,
      })
    ).data,
  thumbnail: async (source: string, messageId: number) =>
    (
      await api.get<Blob>("/telegram/import/thumbnail", {
        params: { source, messageId },
        responseType: "blob",
      })
    ).data,
  start: async (payload: {
    source: string;
    messageIds: number[];
    folderId: string | null;
    mode: "copy" | "reference";
  }) =>
    (await api.post<{ id: string }>("/telegram/import/commit", payload)).data,
  job: async (id: string) =>
    (await api.get<ImportJob>(`/telegram/import/jobs/${id}`)).data,
  folders: async () => (await api.get<Folder[]>("/folders")).data,
  inbox: async (page: number) =>
    (await api.get<FilePage>("/files/inbox", { params: { page } })).data,
  move: async (id: string, folderId: string | null) =>
    (await api.patch<LibraryFile>(`/files/${id}`, { folderId })).data,
  remove: async (id: string) => {
    await api.delete(`/files/${id}`);
  },
};
