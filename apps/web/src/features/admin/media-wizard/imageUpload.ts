import { filesApi, CHUNK_BYTES } from "../../files/api/filesApi";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function validateImage(file: File): "type" | "size" | null {
  if (!IMAGE_TYPES.has(file.type)) return "type";
  if (file.size > MAX_IMAGE_BYTES || file.size === 0) return "size";
  return null;
}

export async function uploadImage(file: File, signal: AbortSignal, progress: (value: number) => void): Promise<string> {
  const session = await filesApi.createUpload({ name: file.name, size: file.size, mime: file.type, folderId: null });
  try {
    for (let start = 0; start < file.size; start += CHUNK_BYTES) {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      await filesApi.appendChunk({
        id: session.id, chunk: file.slice(start, start + CHUNK_BYTES), start, total: file.size, signal,
        onProgress: (event) => progress(Math.min(90, Math.round(((start + (event.loaded ?? 0)) / file.size) * 90))),
      });
    }
    const result = await filesApi.completeUpload(session.id);
    progress(92);
    for (let attempt = 0; attempt < 90; attempt++) {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      const ready = await filesApi.file(result.id);
      if (ready.status === "ready") { progress(100); return ready.id; }
      if (ready.status === "failed") throw new Error("transfer");
      await new Promise((resolve) => window.setTimeout(resolve, 1000));
    }
    throw new Error("timeout");
  } catch (error) {
    if (signal.aborted) await filesApi.cancelUpload(session.id).catch(() => undefined);
    throw error;
  }
}
