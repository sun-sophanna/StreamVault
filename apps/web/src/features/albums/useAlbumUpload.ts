import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CHUNK_BYTES, filesApi } from "../files/api/filesApi";
import { albumsApi } from "./albumsApi";

export interface AlbumUploadTask {
  id: string;
  file: File;
  preview: string | null;
  sessionId: string | null;
  fileId: string | null;
  received: number;
  status:
    "queued" | "uploading" | "paused" | "processing" | "failed" | "cancelled";
  error: string | null;
}
export interface UploadDestination {
  chatId: string | null;
  topicId: number | null;
  keepOriginal: boolean;
  overrideDestination?: boolean;
}

export function useAlbumUpload(albumId: string) {
  const [tasks, setTasks] = useState<AlbumUploadTask[]>([]);
  const current = useRef(new Map<string, AlbumUploadTask>());
  const controllers = useRef(new Map<string, AbortController>());
  const active = useRef(new Set<string>());
  const client = useQueryClient();
  const update = (id: string, changes: Partial<AlbumUploadTask>) => {
    const task = current.current.get(id);
    if (!task) return;
    current.current.set(id, { ...task, ...changes });
    setTasks([...current.current.values()]);
  };
  const run = async (id: string, destination: UploadDestination) => {
    let task = current.current.get(id);
    if (!task || active.current.has(id) || task.status === "cancelled") return;
    active.current.add(id);
    update(id, { status: "uploading", error: null });
    try {
      if (!task.sessionId) {
        const session = await albumsApi.createUpload(albumId, {
          name: task.file.name,
          size: task.file.size,
          mime: task.file.type || "application/octet-stream",
          folderId: null,
          destinationChatId: destination.chatId ?? undefined,
          topicId: destination.topicId ?? undefined,
          keepOriginal: destination.keepOriginal,
          overrideDestination: destination.overrideDestination,
        });
        update(id, { sessionId: session.id });
      }
      task = current.current.get(id)!;
      const sessionId = task.sessionId!;
      const saved = await filesApi.uploadSession(sessionId);
      if (
        (saved.status === "queued" || saved.status === "complete") &&
        saved.fileId
      ) {
        update(id, {
          fileId: saved.fileId,
          received: task.file.size,
          status: "processing",
        });
        void client.invalidateQueries({ queryKey: ["admin-album", albumId] });
        return;
      }
      let offset = saved.receivedBytes;
      while (offset < task.file.size) {
        if (current.current.get(id)?.status !== "uploading") return;
        const part = task.file.slice(
          offset,
          Math.min(offset + CHUNK_BYTES, task.file.size),
        );
        const controller = new AbortController();
        controllers.current.set(id, controller);
        const start = offset;
        try {
          const result = await filesApi.appendChunk({
            id: sessionId,
            chunk: part,
            start,
            total: task.file.size,
            signal: controller.signal,
            onProgress: (event) =>
              update(id, {
                received: Math.min(
                  task!.file.size,
                  start + (event.loaded ?? 0),
                ),
              }),
          });
          offset = result.receivedBytes;
          update(id, { received: offset });
        } finally {
          controllers.current.delete(id);
        }
      }
      if (current.current.get(id)?.status !== "uploading") return;
      const created = await filesApi.completeUpload(sessionId);
      update(id, {
        fileId: created.id,
        received: task.file.size,
        status: "processing",
      });
      void client.invalidateQueries({ queryKey: ["admin-album", albumId] });
    } catch (error) {
      const state = current.current.get(id)?.status;
      if (state !== "paused" && state !== "cancelled" && state !== "queued")
        update(id, {
          status: "failed",
          error: error instanceof Error ? error.message : "network",
        });
    } finally {
      active.current.delete(id);
      if (current.current.get(id)?.status === "queued")
        void run(id, destination);
    }
  };
  const add = (files: FileList | File[], destination: UploadDestination) => {
    const ids: string[] = [];
    for (const file of Array.from(files)) {
      const id = crypto.randomUUID();
      const valid =
        file.size > 0 &&
        file.size <= 4 * 1024 * 1024 * 1024 &&
        /^(image|video)\//.test(file.type);
      current.current.set(id, {
        id,
        file,
        preview:
          file.type.startsWith("image/") || file.type.startsWith("video/")
            ? URL.createObjectURL(file)
            : null,
        sessionId: null,
        fileId: null,
        received: 0,
        status: valid ? "queued" : "failed",
        error: valid ? null : "invalid",
      });
      if (valid) ids.push(id);
    }
    setTasks([...current.current.values()]);
    ids.forEach((id) => void run(id, destination));
  };
  const pause = (id: string) => {
    update(id, { status: "paused" });
    controllers.current.get(id)?.abort();
  };
  const resume = (id: string, destination: UploadDestination) => {
    if (active.current.has(id)) update(id, { status: "queued" });
    else void run(id, destination);
  };
  const cancel = async (id: string) => {
    const task = current.current.get(id);
    update(id, { status: "cancelled" });
    controllers.current.get(id)?.abort();
    if (task?.sessionId) await filesApi.cancelUpload(task.sessionId);
  };
  return { tasks, add, pause, resume, retry: resume, cancel };
}
