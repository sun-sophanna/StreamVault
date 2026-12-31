import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CHUNK_BYTES, filesApi, MAX_FILE_BYTES } from "./api/filesApi";
import {
  useAppendChunk,
  useCancelUpload,
  useCompleteUpload,
  useCreateUpload,
} from "./api/hooks";
import { rememberStartedJob } from "../admin/api/startedJobs";

export type QueueStatus =
  "queued" | "uploading" | "paused" | "processing" | "failed" | "cancelled";
export interface QueueItem {
  id: string;
  file: File;
  folderId: string | null;
  sessionId: string | null;
  fileId: string | null;
  receivedBytes: number;
  status: QueueStatus;
  error: "size" | "network" | null;
}

export function useUploadQueue() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const tasks = useRef(new Map<string, QueueItem>());
  const controllers = useRef(new Map<string, AbortController>());
  const running = useRef(new Set<string>());
  const client = useQueryClient();
  const create = useCreateUpload();
  const append = useAppendChunk();
  const complete = useCompleteUpload();
  const cancelSession = useCancelUpload();

  const update = useCallback((id: string, changes: Partial<QueueItem>) => {
    const current = tasks.current.get(id);
    if (!current) return;
    tasks.current.set(id, { ...current, ...changes });
    setItems([...tasks.current.values()]);
  }, []);

  const run = useCallback(
    async function runUpload(id: string) {
      let task = tasks.current.get(id);
      if (!task || task.status === "cancelled" || running.current.has(id))
        return;
      running.current.add(id);
      update(id, { status: "uploading", error: null });
      try {
        if (!task.sessionId) {
          const created = await create.mutateAsync({
            name: task.file.name,
            size: task.file.size,
            mime: task.file.type || "application/octet-stream",
            folderId: task.folderId,
          });
          update(id, { sessionId: created.id });
          task = tasks.current.get(id);
          if (task?.status === "cancelled") {
            await cancelSession.mutateAsync(created.id);
            return;
          }
          if (task?.status === "paused") return;
        }
        task = tasks.current.get(id);
        if (!task?.sessionId) return;
        const sessionId = task.sessionId;
        const total = task.file.size;
        const session = await client.fetchQuery({
          queryKey: ["upload-session", sessionId],
          queryFn: () => filesApi.uploadSession(sessionId),
          staleTime: 0,
        });
        if (session.status === "queued" && session.fileId) {
          update(id, {
            fileId: session.fileId,
            receivedBytes: task.file.size,
            status: "processing",
          });
          return;
        }
        if (session.status !== "receiving")
          throw new Error("Upload session cannot resume");
        let offset = session.receivedBytes;
        update(id, { receivedBytes: offset });
        while (offset < total) {
          task = tasks.current.get(id);
          if (!task || task.status !== "uploading") return;
          const blob = task.file.slice(
            offset,
            Math.min(offset + CHUNK_BYTES, task.file.size),
          );
          const controller = new AbortController();
          controllers.current.set(id, controller);
          const base = offset;
          try {
            const result = await append.mutateAsync({
              id: session.id,
              chunk: blob,
              start: base,
              total: task.file.size,
              signal: controller.signal,
              onProgress: (event) =>
                update(id, {
                  receivedBytes: Math.min(
                    task!.file.size,
                    base + (event.loaded ?? 0),
                  ),
                }),
            });
            offset = result.receivedBytes;
            update(id, { receivedBytes: offset });
          } catch (error) {
            task = tasks.current.get(id);
            if (
              task?.status === "paused" ||
              task?.status === "cancelled" ||
              task?.status === "queued"
            )
              return;
            const current = await filesApi.uploadSession(session.id);
            if (current.receivedBytes > base) {
              offset = current.receivedBytes;
              update(id, { receivedBytes: offset });
              continue;
            }
            throw error;
          } finally {
            controllers.current.delete(id);
          }
        }
        task = tasks.current.get(id);
        if (!task || task.status !== "uploading") return;
        const file = await complete.mutateAsync(session.id);
        rememberStartedJob("upload", session.id);
        update(id, {
          fileId: file.id,
          receivedBytes: task.file.size,
          status: "processing",
        });
        void client.invalidateQueries({ queryKey: ["library-files"] });
        void client.invalidateQueries({ queryKey: ["admin-jobs"] });
      } catch {
        task = tasks.current.get(id);
        if (
          task &&
          task.status !== "paused" &&
          task.status !== "cancelled" &&
          task.status !== "queued"
        )
          update(id, { status: "failed", error: "network" });
      } finally {
        running.current.delete(id);
        if (tasks.current.get(id)?.status === "queued") void runUpload(id);
      }
    },
    [append, cancelSession, client, complete, create, update],
  );

  const add = useCallback(
    (files: FileList | File[], folderId: string | null) => {
      const added: string[] = [];
      for (const file of Array.from(files)) {
        const id = crypto.randomUUID();
        const valid = file.size > 0 && file.size <= MAX_FILE_BYTES;
        tasks.current.set(id, {
          id,
          file,
          folderId,
          sessionId: null,
          fileId: null,
          receivedBytes: 0,
          status: valid ? "queued" : "failed",
          error: valid ? null : "size",
        });
        if (valid) added.push(id);
      }
      setItems([...tasks.current.values()]);
      for (const id of added) void run(id);
    },
    [run],
  );

  const pause = useCallback(
    (id: string) => {
      update(id, { status: "paused" });
      controllers.current.get(id)?.abort();
    },
    [update],
  );

  const resume = useCallback(
    (id: string) => {
      if (running.current.has(id)) update(id, { status: "queued" });
      else void run(id);
    },
    [run, update],
  );

  const retry = useCallback(
    async (id: string, restart = false) => {
      const task = tasks.current.get(id);
      if (!task || task.error === "size") return;
      if (restart && task.fileId) {
        try {
          await filesApi.deleteFile(task.fileId);
        } catch {
          update(id, { status: "failed", error: "network" });
          return;
        }
        update(id, {
          sessionId: null,
          fileId: null,
          receivedBytes: 0,
          status: "queued",
        });
      } else if (task.sessionId) {
        try {
          const session = await filesApi.uploadSession(task.sessionId);
          if (session.status === "failed") {
            await filesApi.cancelUpload(task.sessionId);
            update(id, { sessionId: null, receivedBytes: 0, status: "queued" });
          }
        } catch {
          update(id, { status: "failed", error: "network" });
          return;
        }
      }
      void run(id);
    },
    [run, update],
  );

  const cancel = useCallback(
    async (id: string) => {
      const task = tasks.current.get(id);
      if (!task) return;
      update(id, { status: "cancelled" });
      controllers.current.get(id)?.abort();
      try {
        if (task.fileId) await filesApi.deleteFile(task.fileId);
        else if (task.sessionId)
          await cancelSession.mutateAsync(task.sessionId);
        void client.invalidateQueries({ queryKey: ["library-files"] });
      } catch {
        try {
          if (!task.sessionId) throw new Error("No upload session");
          const session = await filesApi.uploadSession(task.sessionId);
          if (!session.fileId) throw new Error("Upload cannot be cancelled");
          await filesApi.deleteFile(session.fileId);
          update(id, { fileId: session.fileId, status: "cancelled" });
          void client.invalidateQueries({ queryKey: ["library-files"] });
        } catch {
          update(id, { status: "failed", error: "network" });
        }
      }
    },
    [cancelSession, client, update],
  );

  const dismiss = useCallback((id: string) => {
    tasks.current.delete(id);
    setItems([...tasks.current.values()]);
  }, []);
  return { items, add, pause, resume, retry, cancel, dismiss };
}
