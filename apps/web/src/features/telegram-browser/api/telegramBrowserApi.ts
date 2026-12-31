import { api } from "../../../lib/apiClient";

export interface TelegramFolder {
  id: string;
  title: string;
  emoji: string | null;
}
export interface TelegramChat {
  id: string;
  title: string;
  type: "channel" | "supergroup" | "group";
  isForum: boolean;
  memberCount: number | null;
  lastMessageDate: string | null;
  hasAvatar: boolean;
  avatarUrl: string | null;
}
export interface TelegramTopic {
  id: number;
  title: string;
  iconEmoji: string | null;
  iconColor: number;
  lastMessageDate: string | null;
}
export interface TelegramMediaItem {
  type: "media";
  chatId: string;
  messageId: number;
  kind: "photo" | "video" | "animation";
  width: number | null;
  height: number | null;
  duration: number | null;
  size: number;
  mime: string;
  caption: string;
  date: string;
  thumbnailUrl: string;
  previewUrl: string;
  alreadyInLibrary: boolean;
  groupedId: string | null;
}
export interface TelegramDivider {
  type: "divider";
  emoji: string;
  date: string;
  messageId: number;
}
export interface TelegramAlbum {
  type: "album";
  groupedId: string;
  items: TelegramMediaItem[];
}
export type TelegramEntry = TelegramMediaItem | TelegramDivider | TelegramAlbum;
export interface TelegramItemRef {
  chatId: string;
  messageId: number;
}
export interface TelegramAddResult extends TelegramItemRef {
  status: "added" | "queued" | "skipped" | "error";
  reason?: string;
  fileId?: string | null;
  jobId?: string;
  mime?: string;
  streamTokenUrl?: string | null;
}
export interface TelegramJob {
  id: string;
  status: "waiting" | "active" | "completed" | "failed" | "delayed";
  progress?: {
    processed: number;
    imported: number;
    skipped: number;
    total: number;
  };
  result?: {
    processed: number;
    imported: number;
    skipped: number;
    total: number;
  };
}
export interface TelegramPlayback {
  url: string;
  mime: string;
  expiresIn: number;
}

export const telegramBrowserApi = {
  folders: async () =>
    (await api.get<TelegramFolder[]>("/telegram/browser/folders")).data,
  chats: async (folderId: string, q: string, cursor: string | null) =>
    (
      await api.get<{ items: TelegramChat[]; nextCursor: string | null }>(
        `/telegram/browser/folders/${encodeURIComponent(folderId)}/chats`,
        {
          params: { q: q || undefined, cursor: cursor || undefined, limit: 10 },
          timeout: 60000,
        },
      )
    ).data,
  topics: async (chatId: string) =>
    (
      await api.get<TelegramTopic[]>(
        `/telegram/browser/chats/${encodeURIComponent(chatId)}/topics`,
      )
    ).data,
  media: async (
    chatId: string,
    topicId: number | null,
    type: "all" | "photo" | "video",
    cursor: number | null,
  ) =>
    (
      await api.get<{ items: TelegramEntry[]; nextCursor: number | null }>(
        `/telegram/browser/chats/${encodeURIComponent(chatId)}/media`,
        {
          params: {
            topicId: topicId ?? undefined,
            type,
            cursor: cursor ?? undefined,
            limit: 30,
          },
        },
      )
    ).data,
  add: async (
    items: TelegramItemRef[],
    mode: "reference" | "copy",
    folderId: string | null,
  ) =>
    (
      await api.post<{ results: TelegramAddResult[] }>(
        "/telegram/browser/add",
        { items, mode, folderId },
      )
    ).data,
  links: async (items: TelegramItemRef[]) =>
    (await api.post<{ text: string }>("/telegram/browser/links", { items }))
      .data,
  createMedia: async (items: TelegramItemRef[]) =>
    (
      await api.post<{ mediaId: string; url: string }>(
        "/telegram/browser/create-media",
        { items },
      )
    ).data,
  job: async (id: string) =>
    (
      await api.get<TelegramJob>(
        `/telegram/browser/jobs/${encodeURIComponent(id)}`,
      )
    ).data,
  playback: async (chatId: string, messageId: number) =>
    (
      await api.post<TelegramPlayback>(
        `/telegram/browser/media/${encodeURIComponent(chatId)}/${messageId}/playback`,
      )
    ).data,
};
