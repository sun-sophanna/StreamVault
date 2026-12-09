import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../../lib/formatters";
import type { SupportedLanguage } from "../../i18n";
import { useFile } from "./api/hooks";
import type { QueueItem } from "./useUploadQueue";

function languageOf(value: string): SupportedLanguage {
  return value.startsWith("en") ? "en" : "km";
}

function UploadRow({
  item,
  onPause,
  onResume,
  onRetry,
  onCancel,
  onDismiss,
}: {
  item: QueueItem;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onRetry: (id: string, restart: boolean) => void;
  onCancel: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  const { t, i18n } = useTranslation("admin");
  const file = useFile(item.fileId);
  const status =
    item.status === "processing" && file.data?.status === "ready"
      ? "ready"
      : item.status === "processing" && file.data?.status === "failed"
        ? "failed"
        : item.status;
  const percent = item.file.size
    ? Math.min(100, Math.round((item.receivedBytes / item.file.size) * 100))
    : 0;
  return (
    <div className="rounded-2xl border border-white/10 bg-[#17151f] p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#6d4aff]/20 text-[#b5a7ff]">
          ↑
        </div>
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold" title={item.file.name}>
            {item.file.name}
          </p>
          <p className="text-sm text-zinc-400">
            {t(`files.queueStatus.${status}`)} ·{" "}
            {formatNumber(item.receivedBytes, languageOf(i18n.language))} /{" "}
            {formatNumber(item.file.size, languageOf(i18n.language))}{" "}
            {t("files.bytes")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {item.status === "uploading" && (
            <button
              className="rounded-full border border-white/15 px-3 py-1 hover:bg-white/10"
              onClick={() => onPause(item.id)}
            >
              {t("files.pause")}
            </button>
          )}
          {item.status === "paused" && (
            <button
              className="rounded-full border border-white/15 px-3 py-1 hover:bg-white/10"
              onClick={() => onResume(item.id)}
            >
              {t("files.resume")}
            </button>
          )}
          {status === "failed" && item.error !== "size" && (
            <button
              className="rounded-full border border-[#6d4aff]/50 px-3 py-1 text-[#b5a7ff] hover:bg-[#6d4aff]/10"
              onClick={() => onRetry(item.id, Boolean(item.fileId))}
            >
              {t("files.retry")}
            </button>
          )}
          {status !== "ready" && status !== "cancelled" && (
            <button
              className="rounded-full border border-red-400/30 px-3 py-1 text-red-200 hover:bg-red-400/10"
              onClick={() => onCancel(item.id)}
            >
              {t("files.cancel")}
            </button>
          )}
          {(status === "ready" || status === "cancelled") && (
            <button
              className="rounded-full border border-white/15 px-3 py-1 hover:bg-white/10"
              onClick={() => onDismiss(item.id)}
            >
              {t("files.dismiss")}
            </button>
          )}
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-[#6d4aff] transition-[width]"
          style={{ width: `${percent}%` }}
        />
      </div>
      {item.error === "size" && (
        <p className="mt-2 text-sm text-red-300">{t("files.sizeError")}</p>
      )}
      {item.error === "network" && (
        <p className="mt-2 text-sm text-red-300">{t("files.uploadError")}</p>
      )}
    </div>
  );
}

export function UploadQueuePanel({
  items,
  onFiles,
  onPick,
  onPause,
  onResume,
  onRetry,
  onCancel,
  onDismiss,
}: {
  items: QueueItem[];
  onFiles: (files: FileList) => void;
  onPick: () => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onRetry: (id: string, restart: boolean) => void;
  onCancel: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  const { t, i18n } = useTranslation("admin");
  const [dragging, setDragging] = useState(false);
  return (
    <section
      id="uploads"
      className="rounded-2xl border border-white/10 bg-white/[0.045] p-5 sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t("files.uploadQueue")}</h2>
          <p className="text-sm text-zinc-400">{t("files.uploadQueueHelp")}</p>
        </div>
        <span className="rounded-full bg-[#6d4aff]/15 px-3 py-1 text-sm text-[#b5a7ff]">
          {formatNumber(items.length, languageOf(i18n.language))}
        </span>
      </div>
      <button
        type="button"
        className={`w-full rounded-2xl border border-dashed px-5 py-8 text-center transition ${dragging ? "border-[#6d4aff] bg-[#6d4aff]/15" : "border-white/20 bg-[#111018] hover:border-[#6d4aff]/60"}`}
        onClick={onPick}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (event.dataTransfer.files.length)
            onFiles(event.dataTransfer.files);
        }}
      >
        <span className="mb-2 block text-3xl text-[#a99aff]">⇧</span>
        <span className="block font-semibold">{t("files.dropFiles")}</span>
        <span className="mt-1 block text-sm text-zinc-400">
          {t("files.dropHelp")}
        </span>
      </button>
      {items.length ? (
        <div className="mt-4 space-y-3">
          {items.map((item) => (
            <UploadRow
              key={item.id}
              item={item}
              onPause={onPause}
              onResume={onResume}
              onRetry={onRetry}
              onCancel={onCancel}
              onDismiss={onDismiss}
            />
          ))}
        </div>
      ) : (
        <p className="mt-4 text-sm text-zinc-500">{t("files.queueEmpty")}</p>
      )}
    </section>
  );
}
