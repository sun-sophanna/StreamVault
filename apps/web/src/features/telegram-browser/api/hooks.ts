import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { telegramBrowserApi, type TelegramItemRef } from "./telegramBrowserApi";

const root = ["telegram-browser"] as const;
export const useTelegramFolders = () =>
  useQuery({
    queryKey: [...root, "folders"],
    queryFn: telegramBrowserApi.folders,
  });
export const useTelegramChats = (folderId: string, q: string) =>
  useInfiniteQuery({
    queryKey: [...root, "chats", folderId, q],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      telegramBrowserApi.chats(folderId, q, pageParam),
    getNextPageParam: (page) => page.nextCursor,
  });
export const useTelegramTopics = (chatId: string | null, enabled: boolean) =>
  useQuery({
    queryKey: [...root, "topics", chatId],
    queryFn: () => telegramBrowserApi.topics(chatId!),
    enabled: Boolean(chatId) && enabled,
  });
export const useTelegramMedia = (
  chatId: string | null,
  topicId: number | null,
  type: "all" | "photo" | "video",
) =>
  useInfiniteQuery({
    queryKey: [...root, "media", chatId, topicId, type],
    enabled: Boolean(chatId),
    initialPageParam: null as number | null,
    queryFn: ({ pageParam }) =>
      telegramBrowserApi.media(chatId!, topicId, type, pageParam),
    getNextPageParam: (page) => page.nextCursor,
  });
export const useTelegramJob = (id: string | null) =>
  useQuery({
    queryKey: [...root, "job", id],
    queryFn: () => telegramBrowserApi.job(id!),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.status === "completed" ||
      query.state.data?.status === "failed"
        ? false
        : 1500,
  });
export function useTelegramAdd() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      items,
      mode,
      folderId,
    }: {
      items: TelegramItemRef[];
      mode: "reference" | "copy";
      folderId: string | null;
    }) => telegramBrowserApi.add(items, mode, folderId),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: [...root, "media"] });
      void client.invalidateQueries({ queryKey: ["library-files"] });
    },
  });
}
export const useTelegramLinks = () =>
  useMutation({
    mutationFn: (items: TelegramItemRef[]) => telegramBrowserApi.links(items),
  });
export function useTelegramCreateMedia() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (items: TelegramItemRef[]) =>
      telegramBrowserApi.createMedia(items),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: [...root, "media"] });
      void client.invalidateQueries({ queryKey: ["library-files"] });
    },
  });
}
export const useTelegramPlayback = () =>
  useMutation({
    mutationFn: ({ chatId, messageId }: TelegramItemRef) =>
      telegramBrowserApi.playback(chatId, messageId),
  });
