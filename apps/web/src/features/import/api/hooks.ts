import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { importApi, type ScanParams } from "./importApi";

export const useLinkStatusQuery = () =>
  useQuery({
    queryKey: ["telegram-link-status"],
    queryFn: importApi.linkStatus,
    refetchInterval: 5000,
  });
export const useLinkCodeMutation = () =>
  useMutation({ mutationFn: importApi.linkCode });
export const useScanQuery = (params: ScanParams | null) =>
  useInfiniteQuery({
    queryKey: ["telegram-scan", params],
    queryFn: ({ pageParam }) => importApi.scan(params!, pageParam),
    enabled: Boolean(params),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
export const useThumbnailQuery = (source: string, messageId: number) =>
  useQuery({
    queryKey: ["telegram-thumbnail", source, messageId],
    queryFn: async () =>
      URL.createObjectURL(await importApi.thumbnail(source, messageId)),
    staleTime: 300000,
    retry: false,
  });
export const useStartImportMutation = () => {
  const client = useQueryClient();
  return useMutation({ mutationFn: importApi.start, onSuccess: () => { void client.invalidateQueries({ queryKey: ["admin-jobs"] }); } });
};
export const useImportJobQuery = (id: string) =>
  useQuery({
    queryKey: ["telegram-import-job", id],
    queryFn: () => importApi.job(id),
    refetchInterval: (query) =>
      ["completed", "failed"].includes(query.state.data?.status ?? "")
        ? false
        : 1500,
  });
export const useFoldersQuery = () =>
  useQuery({ queryKey: ["folders"], queryFn: importApi.folders });
export const useInboxQuery = (page: number) =>
  useQuery({
    queryKey: ["inbox", page],
    queryFn: () => importApi.inbox(page),
    refetchInterval: 5000,
  });
export const useMoveFileMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, folderId }: { id: string; folderId: string | null }) =>
      importApi.move(id, folderId),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["files"] });
      void client.invalidateQueries({ queryKey: ["inbox"] });
    },
  });
};
export const useDeleteFileMutation = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: importApi.remove,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["files"] });
      void client.invalidateQueries({ queryKey: ["inbox"] });
    },
  });
};
