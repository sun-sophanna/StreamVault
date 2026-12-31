import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  FolderIcon,
  MoreHorizontal,
  Plus,
  Upload,
  ListTodo,
  Search,
  Send,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/admin/PageHeader";
import { DataTable } from "../../components/admin/DataTable";
import { FileThumbnail } from "../../components/admin/FileThumbnail";
import { formatNumber } from "../../lib/formatters";
import type { SupportedLanguage } from "../../i18n";
import { Badge } from "../../components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "../../components/ui/breadcrumb";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../../components/ui/sheet";
import { UploadQueuePanel } from "./UploadQueuePanel";
import { useUploadQueue } from "./useUploadQueue";
import {
  useBulkDelete,
  useBulkMove,
  useCreateFolder,
  useDeleteFile,
  useDeleteFolder,
  useFiles,
  useFile,
  useFolders,
  useUpdateFile,
  useUpdateFolder,
} from "./api/hooks";
import type { Folder, LibraryFile } from "./api/filesApi";
import { TelegramBrowser } from "../telegram-browser/TelegramBrowser";

type LibraryDialog =
  | { kind: "create" }
  | { kind: "renameFolder"; folder: Folder }
  | { kind: "moveFolder"; folder: Folder }
  | { kind: "deleteFolder"; folder: Folder }
  | { kind: "renameFile"; file: LibraryFile }
  | { kind: "moveFiles"; ids: string[] }
  | { kind: "deleteFiles"; ids: string[] };
const languageOf = (value: string): SupportedLanguage =>
  value.startsWith("en") ? "en" : "km";
const typeKey = (
  mime: string,
): "files.video" | "files.image" | "files.audio" | "files.other" =>
  mime.startsWith("video/")
    ? "files.video"
    : mime.startsWith("image/")
      ? "files.image"
      : mime.startsWith("audio/")
        ? "files.audio"
        : "files.other";
const sizeLabel = (
  bytes: number,
  language: SupportedLanguage,
  units: { gb: string; mb: string; kb: string },
) => {
  const scale =
    bytes >= 1024 ** 3 ? 1024 ** 3 : bytes >= 1024 ** 2 ? 1024 ** 2 : 1024;
  const unit =
    scale === 1024 ** 3 ? units.gb : scale === 1024 ** 2 ? units.mb : units.kb;
  return `${formatNumber(Math.round((bytes / scale) * 10) / 10, language)} ${unit}`;
};

export function LibraryPage() {
  const { t, i18n } = useTranslation("admin");
  const language = languageOf(i18n.language);
  const [searchParams, setSearchParams] = useSearchParams();
  const folderId = searchParams.get("folder");
  const focusedFileId = searchParams.get("file");
  const focusedFile = useFile(focusedFileId);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [dialog, setDialog] = useState<LibraryDialog | null>(null);
  const [draft, setDraft] = useState("");
  const [target, setTarget] = useState("");
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [telegramOpen, setTelegramOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const folders = useFolders();
  const files = useFiles({
    folderId,
    q: search,
    page,
    limit: 20,
    sort: "createdAt:desc",
  });
  const createFolder = useCreateFolder();
  const updateFolder = useUpdateFolder();
  const deleteFolder = useDeleteFolder();
  const updateFile = useUpdateFile();
  const deleteFile = useDeleteFile();
  const bulkMove = useBulkMove();
  const bulkDelete = useBulkDelete();
  const queue = useUploadQueue();

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchInput]);
  useEffect(() => {
    setPage(1);
    setSelected([]);
  }, [folderId, search]);
  useEffect(() => {
    const item = focusedFile.data;
    if (!item || !focusedFileId) return;
    if (folderId !== item.folderId)
      setSearchParams(
        item.folderId
          ? { folder: item.folderId, file: focusedFileId }
          : { file: focusedFileId },
        { replace: true },
      );
    if (searchInput !== item.name) setSearchInput(item.name);
    setSelected((old) => (old.includes(focusedFileId) ? old : [focusedFileId]));
  }, [focusedFile.data, focusedFileId, folderId, searchInput, setSearchParams]);
  useEffect(() => {
    if (
      folders.data &&
      folderId &&
      !folders.data.some((folder) => folder.id === folderId)
    )
      setSearchParams({}, { replace: true });
  }, [folderId, folders.data, setSearchParams]);

  const path = useMemo(() => {
    const result: Folder[] = [];
    const byId = new Map(folders.data?.map((folder) => [folder.id, folder]));
    const seen = new Set<string>();
    let cursor = folderId;
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      const folder = byId.get(cursor);
      if (!folder) break;
      result.unshift(folder);
      cursor = folder.parentId;
    }
    return result;
  }, [folderId, folders.data]);
  const childFolders = (folders.data ?? []).filter(
    (folder) =>
      folder.parentId === folderId &&
      folder.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const fileItems = files.data?.items ?? [];
  const currentCount = childFolders.length + (files.data?.total ?? 0);
  const navigate = (id: string | null) => {
    setSearchParams(id ? { folder: id } : {});
    setSelected([]);
  };
  const openDialog = (value: LibraryDialog) => {
    setDialog(value);
    setDraft(
      value.kind === "renameFolder"
        ? value.folder.name
        : value.kind === "renameFile"
          ? value.file.name
          : "",
    );
    setTarget("");
    setDialogError(false);
  };
  const blockedFolderIds = new Set<string>();
  if (dialog?.kind === "moveFolder") {
    blockedFolderIds.add(dialog.folder.id);
    let changed = true;
    while (changed) {
      changed = false;
      for (const folder of folders.data ?? [])
        if (
          folder.parentId &&
          blockedFolderIds.has(folder.parentId) &&
          !blockedFolderIds.has(folder.id)
        ) {
          blockedFolderIds.add(folder.id);
          changed = true;
        }
    }
  }
  const submitDialog = async () => {
    if (!dialog) return;
    setDialogBusy(true);
    setDialogError(false);
    try {
      switch (dialog.kind) {
        case "create":
          await createFolder.mutateAsync({
            name: draft.trim(),
            parentId: folderId,
          });
          break;
        case "renameFolder":
          await updateFolder.mutateAsync({
            id: dialog.folder.id,
            name: draft.trim(),
          });
          break;
        case "moveFolder":
          await updateFolder.mutateAsync({
            id: dialog.folder.id,
            parentId: target || null,
          });
          break;
        case "deleteFolder":
          await deleteFolder.mutateAsync(dialog.folder.id);
          break;
        case "renameFile":
          await updateFile.mutateAsync({
            id: dialog.file.id,
            name: draft.trim(),
          });
          break;
        case "moveFiles":
          if (dialog.ids.length === 1)
            await updateFile.mutateAsync({
              id: dialog.ids[0]!,
              folderId: target || null,
            });
          else
            await bulkMove.mutateAsync({
              ids: dialog.ids,
              folderId: target || null,
            });
          setSelected([]);
          break;
        case "deleteFiles":
          if (dialog.ids.length === 1)
            await deleteFile.mutateAsync(dialog.ids[0]!);
          else await bulkDelete.mutateAsync(dialog.ids);
          setSelected([]);
          break;
      }
      setDialog(null);
    } catch {
      setDialogError(true);
    } finally {
      setDialogBusy(false);
    }
  };
  const dialogTitle =
    dialog?.kind === "create"
      ? t("files.newFolder")
      : dialog?.kind === "renameFolder" || dialog?.kind === "renameFile"
        ? t("files.rename")
        : dialog?.kind === "moveFolder" || dialog?.kind === "moveFiles"
          ? t("files.move")
          : t("files.delete");
  const isFileSheet =
    dialog?.kind === "renameFile" ||
    (dialog?.kind === "moveFiles" && dialog.ids.length === 1);
  const dialogFields = dialog && (
    <>
      {(dialog.kind === "create" ||
        dialog.kind === "renameFolder" ||
        dialog.kind === "renameFile") && (
        <div className="space-y-2">
          <Label htmlFor="library-name">{t("files.name")}</Label>
          <Input
            id="library-name"
            autoFocus
            value={draft}
            maxLength={255}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && draft.trim()) void submitDialog();
            }}
          />
        </div>
      )}
      {(dialog.kind === "moveFolder" || dialog.kind === "moveFiles") && (
        <div className="space-y-2">
          <Label htmlFor="library-destination">{t("files.destination")}</Label>
          <Select
            value={target || "root"}
            onValueChange={(value) =>
              setTarget(value === "root" ? "" : (value ?? ""))
            }
          >
            <SelectTrigger id="library-destination">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="root">{t("files.root")}</SelectItem>
              {folders.data
                ?.filter((folder) => !blockedFolderIds.has(folder.id))
                .map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>
                    {folder.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {(dialog.kind === "deleteFolder" || dialog.kind === "deleteFiles") && (
        <p className="text-sm text-muted-foreground">
          {dialog.kind === "deleteFolder"
            ? t("files.deleteFolderConfirm")
            : t("files.deleteFilesConfirm", { count: dialog.ids.length })}
        </p>
      )}
      {dialogError && (
        <p role="alert" className="text-sm text-destructive">
          {dialog.kind === "deleteFolder"
            ? t("files.deleteFolderError")
            : t("files.actionError")}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          disabled={dialogBusy}
          onClick={() => setDialog(null)}
        >
          {t("files.cancel")}
        </Button>
        <Button
          variant={
            dialog.kind === "deleteFolder" || dialog.kind === "deleteFiles"
              ? "destructive"
              : "default"
          }
          disabled={
            dialogBusy ||
            ((dialog.kind === "create" ||
              dialog.kind === "renameFolder" ||
              dialog.kind === "renameFile") &&
              !draft.trim())
          }
          onClick={() => void submitDialog()}
        >
          {dialog.kind === "deleteFolder" || dialog.kind === "deleteFiles"
            ? t("files.delete")
            : t("files.save")}
        </Button>
      </div>
    </>
  );

  const columns: ColumnDef<LibraryFile>[] = [
    {
      accessorKey: "name",
      header: t("files.columnName"),
      cell: ({ row }) => (
        <div className="flex min-w-44 items-center gap-3">
          <FileThumbnail
            fileId={row.original.id}
            name={row.original.name}
            kind={
              row.original.mime.startsWith("image/")
                ? "image"
                : row.original.mime.startsWith("video/")
                  ? "video"
                  : "file"
            }
          />
          <span
            className="min-w-0 truncate font-medium"
            title={row.original.name}
          >
            {row.original.name}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "size",
      header: t("files.columnSize"),
      sortingFn: (a, b) => Number(a.original.size) - Number(b.original.size),
      cell: ({ row }) =>
        sizeLabel(Number(row.original.size), language, {
          gb: t("files.unitGb"),
          mb: t("files.unitMb"),
          kb: t("files.unitKb"),
        }),
    },
    {
      accessorKey: "mime",
      header: t("files.columnType"),
      cell: ({ row }) => t(typeKey(row.original.mime)),
    },
    {
      accessorKey: "telegramMessageId",
      header: t("files.columnTelegram"),
      cell: ({ row }) =>
        row.original.telegramMessageId && row.original.channelId
          ? `${row.original.channelId.slice(0, 6)}… #${row.original.telegramMessageId}`
          : "—",
    },
    {
      accessorKey: "status",
      header: t("files.columnStatus"),
      cell: ({ row }) => (
        <Badge
          variant="secondary"
          className={
            row.original.status === "failed"
              ? "text-destructive"
              : row.original.status === "ready"
                ? "text-emerald-700 dark:text-emerald-300"
                : "text-primary"
          }
        >
          {t(
            row.original.status === "ready"
              ? "files.statusReady"
              : row.original.status === "failed"
                ? "files.statusFailed"
                : row.original.status === "processing"
                  ? "files.statusProcessing"
                  : "files.statusUploading",
          )}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: t("files.columnActions"),
      enableHiding: false,
      enableSorting: false,
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("files.columnActions")}
              />
            }
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() =>
                openDialog({ kind: "renameFile", file: row.original })
              }
            >
              {t("files.rename")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                openDialog({ kind: "moveFiles", ids: [row.original.id] })
              }
            >
              {t("files.move")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                openDialog({ kind: "deleteFiles", ids: [row.original.id] })
              }
            >
              {t("files.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <main className="space-y-6">
      <PageHeader
        title={t("files.title")}
        description={t("files.subtitle")}
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => openDialog({ kind: "create" })}
            >
              <Plus className="size-4" />
              {t("files.newFolder")}
            </Button>
            <Button onClick={() => inputRef.current?.click()}>
              <Upload className="size-4" />
              {t("files.upload")}
            </Button>
            <input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(event) => {
                if (event.target.files) {
                  queue.add(event.target.files, folderId);
                  setQueueOpen(true);
                }
                event.target.value = "";
              }}
            />
          </>
        }
      />
      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Breadcrumb aria-label={t("files.breadcrumb")}>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate(null)}
                  >
                    {t("files.root")}
                  </Button>
                </BreadcrumbItem>
                {path.map((folder) => (
                  <Fragment key={folder.id}>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(folder.id)}
                      >
                        {folder.name}
                      </Button>
                    </BreadcrumbItem>
                  </Fragment>
                ))}
              </BreadcrumbList>
            </Breadcrumb>
            <span className="text-sm text-muted-foreground">
              {t("files.itemCount", { count: currentCount })}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                className="pl-10"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={t("files.searchPlaceholder")}
                aria-label={t("files.search")}
              />
            </div>
            <Button variant="outline" render={<Link to="/admin/import" />}>
              {t("files.importTelegram")}
            </Button>
            <Button variant="outline" onClick={() => setTelegramOpen(true)}>
              <Send className="size-4" />
              {t("browseTelegram", { ns: "telegramBrowser" })}
            </Button>
            <Dialog open={telegramOpen} onOpenChange={setTelegramOpen}>
              <DialogContent
                style={{
                  width: "min(96vw, 92rem)",
                  maxWidth: "none",
                  height: "90dvh",
                }}
                className="overflow-hidden p-2"
                aria-describedby={undefined}
                showCloseButton={false}
              >
                <DialogTitle className="sr-only">
                  {t("title", { ns: "telegramBrowser" })}
                </DialogTitle>
                <TelegramBrowser onClose={() => setTelegramOpen(false)} />
              </DialogContent>
            </Dialog>
            <Sheet open={queueOpen} onOpenChange={setQueueOpen}>
              <SheetTrigger render={<Button variant="outline" />}>
                <ListTodo className="size-4" />
                {t("files.sidebarUploads")}
                {queue.items.length > 0 && (
                  <Badge variant="secondary">{queue.items.length}</Badge>
                )}
              </SheetTrigger>
              <SheetContent
                side="right"
                className="w-full overflow-y-auto sm:max-w-xl"
              >
                <SheetHeader>
                  <SheetTitle>{t("files.sidebarUploads")}</SheetTitle>
                </SheetHeader>
                <div className="p-4">
                  <UploadQueuePanel
                    items={queue.items}
                    onFiles={(incoming) => queue.add(incoming, folderId)}
                    onPick={() => inputRef.current?.click()}
                    onPause={queue.pause}
                    onResume={queue.resume}
                    onRetry={(id, restart) => {
                      void queue.retry(id, restart);
                    }}
                    onCancel={(id) => {
                      void queue.cancel(id);
                    }}
                    onDismiss={queue.dismiss}
                  />
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </CardContent>
      </Card>
      {childFolders.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("files.folder")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {childFolders.map((folder) => (
              <div
                key={folder.id}
                className="flex min-w-0 items-center gap-2 rounded-lg border p-2"
              >
                <Button
                  variant="ghost"
                  className="min-w-0 flex-1 justify-start"
                  onClick={() => navigate(folder.id)}
                >
                  <FolderIcon className="size-5 shrink-0 text-primary" />
                  <span className="truncate">{folder.name}</span>
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("files.columnActions")}
                      />
                    }
                  >
                    <MoreHorizontal className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() =>
                        openDialog({ kind: "renameFolder", folder })
                      }
                    >
                      {t("files.rename")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => openDialog({ kind: "moveFolder", folder })}
                    >
                      {t("files.move")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        openDialog({ kind: "deleteFolder", folder })
                      }
                    >
                      {t("files.delete")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      <section
        className="space-y-3"
        aria-label={path.at(-1)?.name ?? t("files.allFiles")}
      >
        <h2 className="text-lg font-semibold">
          {path.at(-1)?.name ?? t("files.allFiles")}
        </h2>
        <DataTable
          data={fileItems}
          columns={columns}
          loading={folders.isLoading || files.isLoading}
          error={folders.isError || files.isError}
          onRetry={() => {
            void folders.refetch();
            void files.refetch();
          }}
          showSearch={false}
          showPagination={false}
          pageSize={20}
          selectedIds={selected}
          onSelectedIdsChange={setSelected}
          visibilityStorageKey="streamvault:library-columns"
          emptyTitle={
            search ? t("files.noSearchResults") : t("files.emptyTitle")
          }
          emptyDescription={
            search ? t("files.noSearchHelp") : t("files.emptyHelp")
          }
          bulkActions={(rows) => (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  openDialog({
                    kind: "moveFiles",
                    ids: rows.map((row) => row.id),
                  })
                }
              >
                {t("files.move")}
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() =>
                  openDialog({
                    kind: "deleteFiles",
                    ids: rows.map((row) => row.id),
                  })
                }
              >
                {t("files.delete")}
              </Button>
            </>
          )}
        />
      </section>
      {files.data && files.data.pages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">
            {t("files.pageCount", {
              page: formatNumber(page, language),
              pages: formatNumber(files.data.pages, language),
            })}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={page === 1 || files.isPlaceholderData}
              onClick={() => {
                setPage(page - 1);
                setSelected([]);
              }}
            >
              {t("files.previous")}
            </Button>
            <Button
              variant="outline"
              disabled={page >= files.data.pages || files.isPlaceholderData}
              onClick={() => {
                setPage(page + 1);
                setSelected([]);
              }}
            >
              {t("files.next")}
            </Button>
          </div>
        </div>
      )}
      <Dialog
        open={Boolean(dialog && !isFileSheet)}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
          </DialogHeader>
          <div className="space-y-5">{dialogFields}</div>
        </DialogContent>
      </Dialog>
      <Sheet
        open={Boolean(dialog && isFileSheet)}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-md"
        >
          <SheetHeader>
            <SheetTitle>{dialogTitle}</SheetTitle>
          </SheetHeader>
          <div className="space-y-5 p-4">{dialogFields}</div>
        </SheetContent>
      </Sheet>
    </main>
  );
}
