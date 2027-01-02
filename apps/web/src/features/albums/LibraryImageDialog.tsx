import { useEffect, useState } from "react";
import { ImageOff, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { useFile, useFiles } from "../files/api/hooks";
import type { LibraryFile } from "../files/api/filesApi";
import { apiBaseUrl } from "../../lib/apiBaseUrl";

const PAGE_SIZE = 36;

function imageUrl(file: LibraryFile, full = false) {
  return `${apiBaseUrl}/files/${file.id}/${full ? "image" : file.thumbnailFileId ? "thumbnail" : "image"}`;
}

export function LibraryImageDialog({
  open,
  onOpenChange,
  value,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: string | null;
  onChange: (id: string) => void;
}) {
  const { t } = useTranslation("albums");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [previewId, setPreviewId] = useState<string | null>(value);
  const selected = useFile(previewId);
  const files = useFiles({ folderId: null, q: query, page, limit: PAGE_SIZE, sort: "createdAt:desc", all: true, type: "image" }, open);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (open) setPreviewId(value);
  }, [open, value]);

  const visible = files.data?.items.filter((file) => file.mime.startsWith("image/")) ?? [];
  const preview = visible.find((file) => file.id === previewId) ?? selected.data;
  const pageCount = Math.max(1, Math.ceil((files.data?.total ?? 0) / PAGE_SIZE));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        style={{ width: "min(calc(100vw - 1rem), 72rem)", maxWidth: "none" }}
        className="flex h-[min(92dvh,48rem)] flex-col gap-3 overflow-hidden p-4 sm:p-5"
      >
        <DialogHeader><DialogTitle>{t("pickLibraryImage")}</DialogTitle></DialogHeader>
        <div className="relative shrink-0">
          <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); setPreviewId(null); }} placeholder={t("librarySearch")} aria-label={t("librarySearch")} className="pl-9" />
        </div>
        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(10rem,0.6fr)] gap-4 md:grid-cols-[minmax(0,1fr)_minmax(15rem,19rem)] md:grid-rows-1">
          <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-muted/20">
            <div className="min-h-0 flex-1 overflow-y-auto p-2 sm:p-3">
              {files.isPending || files.isFetching ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5" aria-label={t("loadingMore")}>
                  {Array.from({ length: 15 }, (_, index) => <div key={index} className="aspect-square animate-pulse rounded-lg bg-muted" />)}
                </div>
              ) : files.isError ? (
                <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center text-sm text-destructive">
                  <p>{t("libraryLoadError")}</p><Button type="button" size="sm" variant="outline" onClick={() => void files.refetch()}>{t("retry")}</Button>
                </div>
              ) : visible.length === 0 ? (
                <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground"><ImageOff className="size-8" /><p>{t("libraryNoImages")}</p></div>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                  {visible.map((file) => (
                    <button
                      type="button"
                      key={file.id}
                      aria-label={file.name}
                      aria-pressed={previewId === file.id}
                      disabled={file.status !== "ready"}
                      onClick={() => setPreviewId(file.id)}
                      onDoubleClick={() => { onChange(file.id); onOpenChange(false); }}
                      className="group min-w-0 rounded-lg border-2 border-transparent p-1 text-left outline-none transition-colors hover:bg-accent focus-visible:border-primary aria-pressed:border-primary aria-pressed:bg-primary/10 disabled:opacity-50"
                    >
                      <img src={imageUrl(file)} alt="" loading="lazy" className="aspect-square w-full rounded-md bg-muted object-cover" />
                      <span className="mt-1 block truncate text-xs text-foreground" title={file.name}>{file.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center justify-between gap-2 border-t p-2 text-xs sm:p-3">
              <span className="text-muted-foreground">{t("libraryResults", { count: files.data?.total ?? 0 })}</span>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" disabled={page <= 1 || files.isFetching} onClick={() => { setPage((old) => old - 1); setPreviewId(null); }}>{t("previous")}</Button>
                <span className="tabular-nums">{page} / {pageCount}</span>
                <Button type="button" variant="outline" size="sm" disabled={page >= pageCount || files.isFetching} onClick={() => { setPage((old) => old + 1); setPreviewId(null); }}>{t("next")}</Button>
              </div>
            </div>
          </div>
          <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-card">
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-muted/30 p-3">
              {preview?.mime.startsWith("image/") ? <img key={preview.id} src={imageUrl(preview, true)} alt={preview.name} className="max-h-full max-w-full rounded-md object-contain" /> : <div className="flex flex-col items-center gap-2 text-center text-sm text-muted-foreground"><ImageOff className="size-9" /><p>{t("libraryPreviewHint")}</p></div>}
            </div>
            <div className="shrink-0 space-y-2 border-t p-3">
              <p className="truncate text-sm font-medium" title={preview?.name}>{preview?.name ?? t("libraryPreviewHint")}</p>
              {preview && <p className="text-xs text-muted-foreground">{[preview.width && preview.height ? `${preview.width} × ${preview.height}` : null, preview.mime].filter(Boolean).join(" · ")}</p>}
              <Button type="button" className="w-full" disabled={!preview || preview.status !== "ready"} onClick={() => { if (preview) { onChange(preview.id); onOpenChange(false); } }}>{t("chooseImage")}</Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
