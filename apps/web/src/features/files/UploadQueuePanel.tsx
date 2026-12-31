import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Upload } from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Progress } from "../../components/ui/progress";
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
    <div className="rounded-xl border bg-card p-4 text-card-foreground">
      <div className="flex flex-wrap items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
          <Upload className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="break-words font-semibold" title={item.file.name}>
            {item.file.name}
          </p>
          <p className="text-sm text-muted-foreground">
            {t(`files.queueStatus.${status}`)} ·{" "}
            {formatNumber(item.receivedBytes, languageOf(i18n.language))} /{" "}
            {formatNumber(item.file.size, languageOf(i18n.language))}{" "}
            {t("files.bytes")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {item.status === "uploading" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onPause(item.id)}
            >
              {t("files.pause")}
            </Button>
          )}
          {item.status === "paused" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onResume(item.id)}
            >
              {t("files.resume")}
            </Button>
          )}
          {status === "failed" && item.error !== "size" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onRetry(item.id, Boolean(item.fileId))}
            >
              {t("files.retry")}
            </Button>
          )}
          {status !== "ready" && status !== "cancelled" && (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => onCancel(item.id)}
            >
              {t("files.cancel")}
            </Button>
          )}
          {(status === "ready" || status === "cancelled") && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDismiss(item.id)}
            >
              {t("files.dismiss")}
            </Button>
          )}
        </div>
      </div>
      <Progress
        className="mt-3"
        value={percent}
        aria-label={t("files.uploadQueue")}
      />
      {item.error === "size" && (
        <p className="mt-2 text-sm text-destructive">{t("files.sizeError")}</p>
      )}
      {item.error === "network" && (
        <p className="mt-2 text-sm text-destructive">
          {t("files.uploadError")}
        </p>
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
      className="rounded-xl border bg-card p-5 text-card-foreground sm:p-6"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t("files.uploadQueue")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("files.uploadQueueHelp")}
          </p>
        </div>
        <Badge variant="secondary">
          {formatNumber(items.length, languageOf(i18n.language))}
        </Badge>
      </div>
      <button
        type="button"
        className={`w-full rounded-xl border border-dashed px-5 py-8 text-center transition ${dragging ? "border-primary bg-primary/10" : "border-border bg-muted/30 hover:border-primary/60"}`}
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
        <Upload
          className="mx-auto mb-2 size-7 text-primary"
          aria-hidden="true"
        />
        <span className="block font-semibold">{t("files.dropFiles")}</span>
        <span className="mt-1 block text-sm text-muted-foreground">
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
        <p className="mt-4 text-sm text-muted-foreground">
          {t("files.queueEmpty")}
        </p>
      )}
    </section>
  );
}
