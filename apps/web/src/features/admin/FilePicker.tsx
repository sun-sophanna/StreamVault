import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useFile, useFiles } from "../files/api/hooks";
import type { LibraryFile } from "../files/api/filesApi";
import { mediaPanel } from "./mediaStyles";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { apiBaseUrl } from "../../lib/apiBaseUrl";

type PickerKind = "image" | "video" | "subtitle";
const apiBase = apiBaseUrl;

export function FilePicker({
  label,
  kind,
  value,
  onChange,
  onSelect,
  keepOpen = false,
}: {
  label: string;
  kind: PickerKind;
  value: string | null;
  onChange: (id: string | null) => void;
  onSelect?: (file: LibraryFile) => void;
  keepOpen?: boolean;
}) {
  const { t } = useTranslation("admin");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const selected = useFile(value);
  const files = useFiles({
    folderId: null,
    q: query,
    page,
    limit: 20,
    sort: "createdAt:desc",
    all: true,
    type: kind === "subtitle" ? undefined : kind,
  });
  const visible =
    files.data?.items.filter((file) =>
      kind === "subtitle"
        ? file.mime.startsWith("text/") ||
          /\.(srt|vtt|ass|ssa)$/i.test(file.name)
        : file.mime.startsWith(`${kind}/`),
    ) ?? [];
  const choose = (file: LibraryFile) => {
    onChange(file.id);
    onSelect?.(file);
    if (!keepOpen) setOpen(false);
  };
  return (
    <div className="min-w-0 space-y-2">
      <span className="block text-sm font-medium text-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-9 max-w-full min-w-0 whitespace-normal break-all py-2 text-left leading-snug"
          onClick={() => setOpen((current) => !current)}
        >
          {selected.data?.name ??
            (value ? t("media.selectedFile") : t("media.chooseFile"))}
        </Button>
        {value && (
          <Button type="button" variant="ghost" onClick={() => onChange(null)}>
            {t("media.clear")}
          </Button>
        )}
      </div>
      {value && kind === "image" && (
        <img
          src={`${apiBase}/files/${value}/${selected.data?.thumbnailFileId ? "thumbnail" : "image"}`}
          alt={label}
          className="h-28 w-48 rounded-lg border border-border object-cover"
        />
      )}
      {open && (
        <div className={`${mediaPanel} space-y-3 p-4`}>
          <Input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder={t("media.searchFiles")}
            aria-label={t("media.searchFiles")}
          />
          {files.isPending ? (
            <p className="text-sm text-muted-foreground">
              {t("media.loading")}
            </p>
          ) : files.isError ? (
            <p className="text-sm text-destructive">{t("media.loadError")}</p>
          ) : visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("media.noFiles")}
            </p>
          ) : (
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {visible.map((file) => (
                <Button
                  key={file.id}
                  type="button"
                  variant="ghost"
                  onClick={() => choose(file)}
                  disabled={file.status !== "ready"}
                  className="h-auto w-full justify-start gap-3 rounded-lg px-3 py-2 text-left whitespace-normal"
                >
                  {kind === "image" || (kind === "video" && file.thumbnailFileId) ? (
                    <img
                      src={kind === "image" ? `${apiBase}/files/${file.id}/${file.thumbnailFileId ? "thumbnail" : "image"}` : `${apiBase}/files/${file.thumbnailFileId}/image`}
                      alt=""
                      className="h-10 w-14 rounded-lg object-cover"
                    />
                  ) : (
                    <span className="flex h-10 w-14 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      {kind === "video" ? "▶" : "•"}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-medium">
                      {file.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {file.mime}
                    </span>
                  </span>
                </Button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{t("media.page", { page })}</span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                {t("media.previous")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!files.data || page * 20 >= files.data.total}
                onClick={() => setPage((current) => current + 1)}
              >
                {t("media.next")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
