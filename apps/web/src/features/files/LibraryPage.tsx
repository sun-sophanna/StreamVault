import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../../lib/formatters";
import type { SupportedLanguage } from "../../i18n";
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
import {
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";

const panel =
  "rounded-2xl border border-white/10 bg-[#15141d]/90 shadow-[0_16px_50px_rgba(0,0,0,0.18)]";
const field =
  "w-full rounded-xl border border-white/10 bg-[#191722] px-4 py-2.5 text-white outline-none focus:border-[#6d4aff]";
const pill =
  "rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-zinc-200 transition hover:border-white/30 hover:bg-white/5 disabled:opacity-50";
const primary =
  "rounded-full bg-[#6d4aff] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#8062ff] disabled:opacity-50";
const languageOf = (value: string): SupportedLanguage =>
  value.startsWith("en") ? "en" : "km";
const displaySize = (
  bytes: number,
  language: SupportedLanguage,
  units: { gb: string; mb: string; kb: string },
) => {
  const unit = bytes >= 1024 ** 3 ? "GB" : bytes >= 1024 ** 2 ? "MB" : "KB";
  const scale = unit === "GB" ? 1024 ** 3 : unit === "MB" ? 1024 ** 2 : 1024;
  const label = unit === "GB" ? units.gb : unit === "MB" ? units.mb : units.kb;
  return `${formatNumber(Math.round((bytes / scale) * 10) / 10, language)} ${label}`;
};
type Dialog =
  | { kind: "create" }
  | { kind: "renameFolder"; folder: Folder }
  | { kind: "moveFolder"; folder: Folder }
  | { kind: "deleteFolder"; folder: Folder }
  | { kind: "renameFile"; file: LibraryFile }
  | { kind: "moveFiles"; ids: string[] }
  | { kind: "deleteFiles"; ids: string[] };

function typeKey(
  mime: string,
): "files.video" | "files.image" | "files.audio" | "files.other" {
  if (mime.startsWith("video/")) return "files.video";
  if (mime.startsWith("image/")) return "files.image";
  if (mime.startsWith("audio/")) return "files.audio";
  return "files.other";
}

function StatusBadge({ status }: { status: LibraryFile["status"] }) {
  const { t } = useTranslation("admin");
  const tone =
    status === "ready"
      ? "bg-emerald-400/10 text-emerald-300"
      : status === "failed"
        ? "bg-red-400/10 text-red-300"
        : "bg-[#6d4aff]/15 text-[#b5a7ff]";
  const key =
    status === "ready"
      ? "files.statusReady"
      : status === "failed"
        ? "files.statusFailed"
        : status === "processing"
          ? "files.statusProcessing"
          : "files.statusUploading";
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${tone}`}
    >
      {t(key)}
    </span>
  );
}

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
  const [tableSorting, setTableSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(
    () => {
      try {
        return JSON.parse(
          localStorage.getItem("streamvault:library-columns") ?? "{}",
        ) as VisibilityState;
      } catch {
        return {};
      }
    },
  );
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [draft, setDraft] = useState("");
  const [target, setTarget] = useState("");
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState(false);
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
  const tableColumns = useMemo<ColumnDef<LibraryFile>[]>(
    () => [
      { accessorKey: "name", header: t("files.columnName") },
      {
        accessorKey: "size",
        header: t("files.columnSize"),
        sortingFn: (a, b) => Number(a.original.size) - Number(b.original.size),
      },
      { accessorKey: "mime", header: t("files.columnType") },
      { accessorKey: "telegramMessageId", header: t("files.columnTelegram") },
      { accessorKey: "status", header: t("files.columnStatus") },
    ],
    [t],
  );
  const libraryTable = useReactTable({
    data: fileItems,
    columns: tableColumns,
    state: { sorting: tableSorting, columnVisibility },
    onSortingChange: setTableSorting,
    onColumnVisibilityChange: (update) =>
      setColumnVisibility((old) => {
        const next = typeof update === "function" ? update(old) : update;
        localStorage.setItem(
          "streamvault:library-columns",
          JSON.stringify(next),
        );
        return next;
      }),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });
  const selectedOnPage =
    fileItems.length > 0 &&
    fileItems.every((file) => selected.includes(file.id));
  const currentCount = childFolders.length + (files.data?.total ?? 0);

  const navigate = (id: string | null) => {
    setSearchParams(id ? { folder: id } : {});
    setSelected([]);
  };
  const openDialog = (value: Dialog) => {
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

  return (
    <main className="mx-auto flex max-w-[1600px] gap-6 px-4 py-7 sm:px-8 lg:px-10">
      <aside className={`${panel} hidden h-fit w-56 shrink-0 p-4 lg:block`}>
        <p className="px-3 pb-3 text-xs font-bold uppercase tracking-[0.2em] text-zinc-500">
          {t("files.workspace")}
        </p>
        <nav className="space-y-1 text-sm">
          <Link
            to="/admin/library"
            className="flex items-center gap-3 rounded-xl bg-[#6d4aff]/20 px-3 py-2.5 font-semibold text-[#c5baff]"
          >
            <span aria-hidden="true">▣</span>
            {t("files.sidebarLibrary")}
          </Link>
          <a
            href="#uploads"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <span aria-hidden="true">⇧</span>
            {t("files.sidebarUploads")}
          </a>
          <Link
            to="/admin/import"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <span aria-hidden="true">◎</span>
            {t("files.sidebarChannels")}
          </Link>
          <Link
            to="/admin/media"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-zinc-400 hover:bg-white/5 hover:text-white"
          >
            <span aria-hidden="true">▤</span>
            {t("media.open")}
          </Link>
          <span
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-zinc-600"
            title={t("files.comingSoon")}
          >
            <span aria-hidden="true">♙</span>
            {t("files.sidebarUsers")}
          </span>
          <span
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-zinc-600"
            title={t("files.comingSoon")}
          >
            <span aria-hidden="true">⚙</span>
            {t("files.sidebarSettings")}
          </span>
        </nav>
      </aside>
      <div className="min-w-0 flex-1 space-y-6">
        <nav
          className="flex gap-2 overflow-x-auto pb-1 text-sm lg:hidden"
          aria-label={t("files.workspace")}
        >
          <Link
            to="/admin/library"
            className="shrink-0 rounded-full bg-[#6d4aff]/20 px-4 py-2 font-semibold text-[#c5baff]"
          >
            {t("files.sidebarLibrary")}
          </Link>
          <a href="#uploads" className={pill}>
            {t("files.sidebarUploads")}
          </a>
          <Link to="/admin/import" className={pill}>
            {t("files.sidebarChannels")}
          </Link>
          <Link to="/admin/media" className={pill}>
            {t("media.open")}
          </Link>
          <span
            className="shrink-0 rounded-full px-4 py-2 text-zinc-600"
            title={t("files.comingSoon")}
          >
            {t("files.sidebarUsers")}
          </span>
          <span
            className="shrink-0 rounded-full px-4 py-2 text-zinc-600"
            title={t("files.comingSoon")}
          >
            {t("files.sidebarSettings")}
          </span>
        </nav>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-[0.2em] text-[#a99aff]">
              {t("eyebrow")}
            </p>
            <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">
              {t("files.title")}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">{t("files.subtitle")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className={pill}
              onClick={() => openDialog({ kind: "create" })}
            >
              ＋ {t("files.newFolder")}
            </button>
            <button
              className={primary}
              onClick={() => inputRef.current?.click()}
            >
              ↑ {t("files.upload")}
            </button>
            <input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(event) => {
                if (event.target.files) queue.add(event.target.files, folderId);
                event.target.value = "";
              }}
            />
          </div>
        </header>
        <div className={`${panel} p-4 sm:p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <nav
              className="flex min-w-0 flex-wrap items-center gap-2 text-sm"
              aria-label={t("files.breadcrumb")}
            >
              <button
                className={
                  folderId
                    ? "text-zinc-400 hover:text-white"
                    : "font-semibold text-white"
                }
                onClick={() => navigate(null)}
              >
                {t("files.root")}
              </button>
              {path.map((folder) => (
                <span key={folder.id} className="flex items-center gap-2">
                  <span className="text-zinc-600">/</span>
                  <button
                    className={
                      folder.id === folderId
                        ? "font-semibold text-white"
                        : "text-zinc-400 hover:text-white"
                    }
                    onClick={() => navigate(folder.id)}
                  >
                    {folder.name}
                  </button>
                </span>
              ))}
            </nav>
            <span className="text-xs text-zinc-500">
              {t("files.itemCount", { count: currentCount })}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <div className="relative min-w-[220px] flex-1">
              <span
                aria-hidden="true"
                className="absolute left-3 top-2.5 text-zinc-500"
              >
                ⌕
              </span>
              <input
                className={`${field} pl-10`}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={t("files.searchPlaceholder")}
                aria-label={t("files.search")}
              />
            </div>
            <Link to="/admin/import" className={pill}>
              {t("files.importTelegram")}
            </Link>
          </div>
        </div>
        {selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#6d4aff]/40 bg-[#6d4aff]/10 p-3">
            <span className="mr-auto px-2 text-sm font-semibold text-[#c7bcff]">
              {t("files.selectedCount", { count: selected.length })}
            </span>
            <button
              className={pill}
              onClick={() => openDialog({ kind: "moveFiles", ids: selected })}
            >
              {t("files.move")}
            </button>
            <button
              className={`${pill} text-red-200`}
              onClick={() => openDialog({ kind: "deleteFiles", ids: selected })}
            >
              {t("files.delete")}
            </button>
            <button className={pill} onClick={() => setSelected([])}>
              {t("files.clearSelection")}
            </button>
          </div>
        )}
        <section className={`${panel} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <h2 className="font-semibold">
              {path.at(-1)?.name ?? t("files.allFiles")}
            </h2>
            <span className="text-xs text-zinc-500">
              {t("files.doubleClickHint")}
            </span>
            <details className="relative text-sm">
              <summary>{t("workspace.columns")}</summary>
              <div className="absolute right-0 z-10 min-w-40 rounded-xl border border-[var(--sv-border)] bg-surface p-3 shadow-xl">
                {libraryTable.getAllLeafColumns().map((column) => (
                  <label key={column.id} className="block py-1">
                    <input
                      type="checkbox"
                      checked={column.getIsVisible()}
                      onChange={column.getToggleVisibilityHandler()}
                    />{" "}
                    {typeof column.columnDef.header === "string"
                      ? column.columnDef.header
                      : column.id}
                  </label>
                ))}
                <button
                  type="button"
                  className="sv-admin-secondary mt-2"
                  onClick={() => libraryTable.resetColumnVisibility()}
                >
                  {t("workspace.defaultView")}
                </button>
              </div>
            </details>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="w-12 px-5 py-3">
                    <input
                      type="checkbox"
                      aria-label={t("files.selectPage")}
                      className="accent-[#6d4aff]"
                      checked={selectedOnPage}
                      onChange={() =>
                        setSelected(
                          selectedOnPage
                            ? selected.filter(
                                (id) =>
                                  !fileItems.some((file) => file.id === id),
                              )
                            : [
                                ...new Set([
                                  ...selected,
                                  ...fileItems.map((file) => file.id),
                                ]),
                              ],
                        )
                      }
                    />
                  </th>
                  {(
                    [
                      "name",
                      "size",
                      "mime",
                      "telegramMessageId",
                      "status",
                    ] as const
                  ).map((id) => (
                    <th
                      key={id}
                      hidden={!libraryTable.getColumn(id)?.getIsVisible()}
                      className="px-3 py-3"
                    >
                      <button
                        type="button"
                        onClick={libraryTable
                          .getColumn(id)
                          ?.getToggleSortingHandler()}
                      >
                        {typeof libraryTable.getColumn(id)?.columnDef.header ===
                        "string"
                          ? (libraryTable.getColumn(id)?.columnDef
                              .header as string)
                          : id}
                        {libraryTable.getColumn(id)?.getIsSorted() === "asc"
                          ? " ↑"
                          : libraryTable.getColumn(id)?.getIsSorted() === "desc"
                            ? " ↓"
                            : ""}
                      </button>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right">
                    {t("files.columnActions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {childFolders.map((folder) => (
                  <tr
                    key={folder.id}
                    className="group hover:bg-white/[0.035]"
                    onDoubleClick={() => navigate(folder.id)}
                  >
                    <td className="px-5 py-3" />
                    <td
                      hidden={!libraryTable.getColumn("name")?.getIsVisible()}
                      className="px-3 py-3"
                    >
                      <button
                        className="flex items-center gap-3 text-left font-medium"
                        onClick={() => navigate(folder.id)}
                      >
                        <span className="grid size-9 place-items-center rounded-xl bg-[#6d4aff]/15 text-[#b7a9ff]">
                          ▱
                        </span>
                        <span>{folder.name}</span>
                      </button>
                    </td>
                    <td
                      hidden={!libraryTable.getColumn("size")?.getIsVisible()}
                      className="px-3 py-3 text-zinc-500"
                    >
                      —
                    </td>
                    <td
                      hidden={!libraryTable.getColumn("mime")?.getIsVisible()}
                      className="px-3 py-3 text-zinc-400"
                    >
                      {t("files.folder")}
                    </td>
                    <td
                      hidden={
                        !libraryTable
                          .getColumn("telegramMessageId")
                          ?.getIsVisible()
                      }
                      className="px-3 py-3 text-zinc-500"
                    >
                      —
                    </td>
                    <td
                      hidden={!libraryTable.getColumn("status")?.getIsVisible()}
                      className="px-3 py-3 text-zinc-500"
                    >
                      —
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          className="text-zinc-400 hover:text-white"
                          onClick={() =>
                            openDialog({ kind: "renameFolder", folder })
                          }
                        >
                          {t("files.rename")}
                        </button>
                        <button
                          className="text-zinc-400 hover:text-white"
                          onClick={() =>
                            openDialog({ kind: "moveFolder", folder })
                          }
                        >
                          {t("files.move")}
                        </button>
                        <button
                          className="text-red-300 hover:text-red-200"
                          onClick={() =>
                            openDialog({ kind: "deleteFolder", folder })
                          }
                        >
                          {t("files.delete")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {libraryTable.getRowModel().rows.map(({ original: file }) => (
                  <tr
                    key={file.id}
                    className={`hover:bg-white/[0.035] ${selected.includes(file.id) || focusedFileId === file.id ? "bg-[#6d4aff]/[0.06]" : ""}`}
                  >
                    <td className="px-5 py-3">
                      <input
                        type="checkbox"
                        className="accent-[#6d4aff]"
                        aria-label={t("files.selectFile", { name: file.name })}
                        checked={selected.includes(file.id)}
                        onChange={() =>
                          setSelected((old) =>
                            old.includes(file.id)
                              ? old.filter((id) => id !== file.id)
                              : [...old, file.id],
                          )
                        }
                      />
                    </td>
                    <td
                      hidden={!libraryTable.getColumn("name")?.getIsVisible()}
                      className="max-w-[270px] px-3 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/5 text-[#a99aff]">
                          {file.mime.startsWith("image/") ? "▧" : "▷"}
                        </span>
                        <span
                          className="min-w-0 break-words font-medium"
                          title={file.name}
                        >
                          {file.name}
                        </span>
                      </div>
                    </td>
                    <td
                      hidden={!libraryTable.getColumn("size")?.getIsVisible()}
                      className="px-3 py-3 text-zinc-400"
                    >
                      {displaySize(Number(file.size), language, {
                        gb: t("files.unitGb"),
                        mb: t("files.unitMb"),
                        kb: t("files.unitKb"),
                      })}
                    </td>
                    <td
                      hidden={!libraryTable.getColumn("mime")?.getIsVisible()}
                      className="px-3 py-3 text-zinc-400"
                    >
                      {t(typeKey(file.mime))}
                    </td>
                    <td
                      hidden={
                        !libraryTable
                          .getColumn("telegramMessageId")
                          ?.getIsVisible()
                      }
                      className="px-3 py-3 font-mono text-xs text-zinc-500"
                    >
                      {file.telegramMessageId && file.channelId
                        ? `${file.channelId.slice(0, 6)}… #${file.telegramMessageId}`
                        : "—"}
                    </td>
                    <td
                      hidden={!libraryTable.getColumn("status")?.getIsVisible()}
                      className="px-3 py-3"
                    >
                      <StatusBadge status={file.status} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          className="text-zinc-400 hover:text-white"
                          onClick={() =>
                            openDialog({ kind: "renameFile", file })
                          }
                        >
                          {t("files.rename")}
                        </button>
                        <button
                          className="text-zinc-400 hover:text-white"
                          onClick={() =>
                            openDialog({ kind: "moveFiles", ids: [file.id] })
                          }
                        >
                          {t("files.move")}
                        </button>
                        <button
                          className="text-red-300 hover:text-red-200"
                          onClick={() =>
                            openDialog({ kind: "deleteFiles", ids: [file.id] })
                          }
                        >
                          {t("files.delete")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {(folders.isLoading || files.isLoading) && (
            <div className="p-10 text-center text-zinc-400">
              {t("files.loading")}
            </div>
          )}
          {(folders.isError || files.isError) && (
            <div className="p-10 text-center">
              <p className="text-red-300">{t("files.loadError")}</p>
              <button
                className={`${pill} mt-4`}
                onClick={() => {
                  void folders.refetch();
                  void files.refetch();
                }}
              >
                {t("files.retry")}
              </button>
            </div>
          )}
          {!folders.isLoading &&
            !files.isLoading &&
            !folders.isError &&
            !files.isError &&
            currentCount === 0 && (
              <div className="p-12 text-center">
                <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#6d4aff]/15 text-2xl text-[#b7a9ff]">
                  ▱
                </div>
                <h3 className="mt-4 text-lg font-semibold">
                  {search ? t("files.noSearchResults") : t("files.emptyTitle")}
                </h3>
                <p className="mt-1 text-sm text-zinc-400">
                  {search ? t("files.noSearchHelp") : t("files.emptyHelp")}
                </p>
              </div>
            )}
          {files.data && files.data.pages > 1 && (
            <footer className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-4 text-sm">
              <span className="text-zinc-400">
                {t("files.pageCount", {
                  page: formatNumber(page, language),
                  pages: formatNumber(files.data.pages, language),
                })}
              </span>
              <div className="flex gap-2">
                <button
                  className={pill}
                  disabled={page === 1 || files.isPlaceholderData}
                  onClick={() => {
                    setPage(page - 1);
                    setSelected([]);
                  }}
                >
                  {t("files.previous")}
                </button>
                <button
                  className={pill}
                  disabled={page >= files.data.pages || files.isPlaceholderData}
                  onClick={() => {
                    setPage(page + 1);
                    setSelected([]);
                  }}
                >
                  {t("files.next")}
                </button>
              </div>
            </footer>
          )}
        </section>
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
      {dialog && (
        <div
          className={`fixed inset-0 z-[100] bg-black/70 ${dialog.kind === "renameFile" || (dialog.kind === "moveFiles" && dialog.ids.length === 1) ? "flex justify-end" : "grid place-items-center p-4"}`}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="library-dialog-title"
            className={
              dialog.kind === "renameFile" ||
              (dialog.kind === "moveFiles" && dialog.ids.length === 1)
                ? "h-full w-full max-w-md overflow-y-auto bg-surface p-6 shadow-2xl"
                : `${panel} w-full max-w-md p-6`
            }
          >
            <h2 id="library-dialog-title" className="text-xl font-semibold">
              {dialogTitle}
            </h2>
            {(dialog.kind === "create" ||
              dialog.kind === "renameFolder" ||
              dialog.kind === "renameFile") && (
              <label className="mt-5 block">
                <span className="mb-2 block text-sm text-zinc-300">
                  {t("files.name")}
                </span>
                <input
                  autoFocus
                  className={field}
                  value={draft}
                  maxLength={255}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && draft.trim())
                      void submitDialog();
                  }}
                />
              </label>
            )}
            {(dialog.kind === "moveFolder" || dialog.kind === "moveFiles") && (
              <label className="mt-5 block">
                <span className="mb-2 block text-sm text-zinc-300">
                  {t("files.destination")}
                </span>
                <select
                  className={field}
                  value={target}
                  onChange={(event) => setTarget(event.target.value)}
                >
                  <option value="">{t("files.root")}</option>
                  {folders.data
                    ?.filter((folder) => !blockedFolderIds.has(folder.id))
                    .map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {(dialog.kind === "deleteFolder" ||
              dialog.kind === "deleteFiles") && (
              <p className="mt-4 text-zinc-400">
                {dialog.kind === "deleteFolder"
                  ? t("files.deleteFolderConfirm")
                  : t("files.deleteFilesConfirm", { count: dialog.ids.length })}
              </p>
            )}
            {dialogError && (
              <p className="mt-4 text-sm text-red-300">
                {dialog.kind === "deleteFolder"
                  ? t("files.deleteFolderError")
                  : t("files.actionError")}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                className={pill}
                disabled={dialogBusy}
                onClick={() => setDialog(null)}
              >
                {t("files.cancel")}
              </button>
              <button
                className={
                  dialog.kind === "deleteFolder" ||
                  dialog.kind === "deleteFiles"
                    ? "rounded-full bg-red-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-400 disabled:opacity-50"
                    : primary
                }
                disabled={
                  dialogBusy ||
                  ((dialog.kind === "create" ||
                    dialog.kind === "renameFolder" ||
                    dialog.kind === "renameFile") &&
                    !draft.trim())
                }
                onClick={() => {
                  void submitDialog();
                }}
              >
                {dialog.kind === "deleteFolder" || dialog.kind === "deleteFiles"
                  ? t("files.delete")
                  : t("files.save")}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
