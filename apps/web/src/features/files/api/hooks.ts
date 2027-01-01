import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  filesApi,
  type FilePage,
  type FilesParams,
  type Folder,
  type LibraryFile,
} from "./filesApi";

const folderKey = ["library-folders"] as const;
const filesKey = ["library-files"] as const;
const telegramMediaKey = ["telegram-browser", "media"] as const;
const refreshLibrary = (client: ReturnType<typeof useQueryClient>) => {
  void client.invalidateQueries({ queryKey: folderKey });
  void client.invalidateQueries({ queryKey: filesKey });
};
const refreshTelegramMedia = (client: ReturnType<typeof useQueryClient>) => {
  void client.invalidateQueries({ queryKey: telegramMediaKey });
};

export const useFolders = () =>
  useQuery({ queryKey: folderKey, queryFn: filesApi.folders });
export const useFiles = (params: FilesParams, enabled = true) =>
  useQuery({
    queryKey: [...filesKey, params],
    queryFn: () => filesApi.files(params),
    enabled,
    placeholderData: keepPreviousData,
    refetchInterval: (query) =>
      query.state.data?.items.some(
        (file) => file.status === "uploading" || file.status === "processing",
      )
        ? 2000
        : false,
  });
export const useFile = (id: string | null) =>
  useQuery({
    queryKey: ["library-file", id],
    queryFn: () => filesApi.file(id!),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.status === "uploading" ||
      query.state.data?.status === "processing"
        ? 2000
        : false,
  });
export const useFilePrefill = (id: string | null) =>
  useQuery({
    queryKey: ["library-file-prefill", id],
    queryFn: () => filesApi.prefill(id!),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.status === "pending" ? 2000 : false,
  });
export const useCreateFolder = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: filesApi.createFolder,
    onSuccess: () => refreshLibrary(client),
  });
};
export const useUpdateFolder = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: filesApi.updateFolder,
    onMutate: async (value) => {
      await client.cancelQueries({ queryKey: folderKey });
      const previous = client.getQueryData<Folder[]>(folderKey);
      if (value.name)
        client.setQueryData<Folder[]>(folderKey, (old) =>
          old?.map((folder) =>
            folder.id === value.id ? { ...folder, name: value.name! } : folder,
          ),
        );
      return { previous };
    },
    onError: (_error, _value, context) => {
      if (context?.previous) client.setQueryData(folderKey, context.previous);
    },
    onSettled: () => refreshLibrary(client),
  });
};
export const useDeleteFolder = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: filesApi.deleteFolder,
    onSuccess: () => {
      refreshLibrary(client);
      refreshTelegramMedia(client);
    },
  });
};
export const useUpdateFile = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: filesApi.updateFile,
    onMutate: async (value) => {
      await client.cancelQueries({ queryKey: filesKey });
      const previous = client.getQueriesData<FilePage>({ queryKey: filesKey });
      if (value.name)
        client.setQueriesData<FilePage>({ queryKey: filesKey }, (old) =>
          old
            ? {
                ...old,
                items: old.items.map((file) =>
                  file.id === value.id ? { ...file, name: value.name! } : file,
                ),
              }
            : old,
        );
      return { previous };
    },
    onError: (_error, _value, context) =>
      context?.previous.forEach(([key, data]) =>
        client.setQueryData(key, data),
      ),
    onSettled: () => refreshLibrary(client),
  });
};
export const useDeleteFile = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: filesApi.deleteFile,
    onSuccess: () => {
      refreshLibrary(client);
      refreshTelegramMedia(client);
    },
  });
};
export const useBulkMove = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: filesApi.bulkMove,
    onSuccess: () => refreshLibrary(client),
  });
};
export const useBulkDelete = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: filesApi.bulkDelete,
    onSuccess: () => {
      refreshLibrary(client);
      refreshTelegramMedia(client);
    },
  });
};
export const useCreateUpload = () =>
  useMutation({ mutationFn: filesApi.createUpload });
export const useUploadSession = (id: string | null) =>
  useQuery({
    queryKey: ["upload-session", id],
    queryFn: () => filesApi.uploadSession(id!),
    enabled: Boolean(id),
  });
export const useAppendChunk = () =>
  useMutation({ mutationFn: filesApi.appendChunk });
export const useCompleteUpload = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: filesApi.completeUpload,
    onSuccess: (file: LibraryFile) => {
      void client.setQueryData(["library-file", file.id], file);
      refreshLibrary(client);
    },
  });
};
export const useCancelUpload = () =>
  useMutation({ mutationFn: filesApi.cancelUpload });
