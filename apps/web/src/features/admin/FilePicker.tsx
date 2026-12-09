import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useFile, useFiles } from "../files/api/hooks";
import type { LibraryFile } from "../files/api/filesApi";
import { mediaField, mediaPill, mediaPanel } from "./mediaStyles";

type PickerKind = "image" | "video" | "subtitle";
const apiBase = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export function FilePicker({
  label,
  kind,
  value,
  onChange,
}: {
  label: string;
  kind: PickerKind;
  value: string | null;
  onChange: (id: string | null) => void;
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
    setOpen(false);
  };
  return (
    <div className="space-y-2">
      <span className="block text-sm font-semibold text-zinc-200">{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={mediaPill}
          onClick={() => setOpen((current) => !current)}
        >
          {selected.data?.name ??
            (value ? t("media.selectedFile") : t("media.chooseFile"))}
        </button>
        {value && (
          <button
            type="button"
            className={mediaPill}
            onClick={() => onChange(null)}
          >
            {t("media.clear")}
          </button>
        )}
      </div>
      {value && kind === "image" && (
        <img
          src={`${apiBase}/files/${value}/image`}
          alt={label}
          className="h-28 w-48 rounded-xl object-cover"
        />
      )}
      {open && (
        <div className={`${mediaPanel} space-y-3 p-4`}>
          <input
            className={mediaField}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder={t("media.searchFiles")}
            aria-label={t("media.searchFiles")}
          />
          {files.isPending ? (
            <p className="text-sm text-zinc-400">{t("media.loading")}</p>
          ) : files.isError ? (
            <p className="text-sm text-red-300">{t("media.loadError")}</p>
          ) : visible.length === 0 ? (
            <p className="text-sm text-zinc-400">{t("media.noFiles")}</p>
          ) : (
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {visible.map((file) => (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => choose(file)}
                  disabled={file.status !== "ready"}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/10 disabled:opacity-40"
                >
                  {kind === "image" ? (
                    <img
                      src={`${apiBase}/files/${file.id}/image`}
                      alt=""
                      className="h-10 w-14 rounded-lg object-cover"
                    />
                  ) : (
                    <span className="flex h-10 w-14 items-center justify-center rounded-lg bg-[#6d4aff]/15 text-[#b5a7ff]">
                      {kind === "video" ? "▶" : "•"}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-medium">
                      {file.name}
                    </span>
                    <span className="text-xs text-zinc-500">{file.mime}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
            <span>{t("media.page", { page })}</span>
            <div className="flex gap-2">
              <button
                type="button"
                className={mediaPill}
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                {t("media.previous")}
              </button>
              <button
                type="button"
                className={mediaPill}
                disabled={!files.data || page * 20 >= files.data.total}
                onClick={() => setPage((current) => current + 1)}
              >
                {t("media.next")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
