import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MediaType, UserLocale } from "@streamvault/shared";
import type { ColumnDef } from "@tanstack/react-table";
import { AdminTable } from "./AdminTable";
import {
  useAdminMedia,
  useDeleteMedia,
  usePublishMedia,
  useUpdateMedia,
} from "./api/hooks";
import type { Media } from "./api/mediaApi";

export function MediaListPage() {
  const { t, i18n } = useTranslation("admin");
  const locale = i18n.language.startsWith("en")
    ? UserLocale.English
    : UserLocale.Khmer;
  const media = useAdminMedia();
  const publish = usePublishMedia();
  const remove = useDeleteMedia();
  const update = useUpdateMedia();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<MediaType | "all">("all");
  const [selected, setSelected] = useState<Media | null>(null);
  const [slug, setSlug] = useState("");
  const [error, setError] = useState(false);
  const title = (item: Media) =>
    item.translations.find((row) => row.locale === locale)?.title ??
    item.translations.find((row) => row.locale === UserLocale.English)?.title ??
    item.slug;
  const filtered = useMemo(
    () =>
      (media.data ?? []).filter(
        (item) =>
          (type === "all" || item.type === type) &&
          (!query.trim() ||
            item.slug.toLowerCase().includes(query.toLowerCase()) ||
            item.translations.some((row) =>
              row.title.toLowerCase().includes(query.toLowerCase()),
            )),
      ),
    [media.data, query, type],
  );
  const columns = useMemo<ColumnDef<Media>[]>(
    () => [
      {
        id: "title",
        accessorFn: title,
        header: t("media.titleField"),
        cell: ({ row }) => (
          <span className="font-semibold">{title(row.original)}</span>
        ),
      },
      { accessorKey: "slug", header: t("media.slug") },
      {
        accessorKey: "type",
        header: t("media.type"),
        cell: ({ row }) =>
          row.original.type === MediaType.Movie
            ? t("media.movie")
            : t("media.series"),
      },
      { accessorKey: "year", header: t("media.year") },
      {
        accessorKey: "isPublished",
        header: t("users.status"),
        cell: ({ row }) =>
          row.original.isPublished ? t("media.published") : t("media.draft"),
      },
      {
        id: "actions",
        header: t("files.columnActions"),
        cell: ({ row }) => (
          <Link
            to={`/admin/media/${row.original.id}`}
            className="sv-admin-secondary"
            onClick={(event) => event.stopPropagation()}
          >
            {t("media.edit")}
          </Link>
        ),
      },
    ],
    [t, locale],
  );
  const deleteRows = async (rows: Media[], clear?: () => void) => {
    if (
      !window.confirm(
        t("media.deleteConfirm", { title: rows.map(title).join(", ") }),
      )
    )
      return;
    setError(false);
    try {
      await Promise.all(rows.map((item) => remove.mutateAsync(item.id)));
      clear?.();
      setSelected(null);
    } catch {
      setError(true);
    }
  };
  const toggle = async (item: Media) => {
    setError(false);
    try {
      await publish.mutateAsync({
        id: item.id,
        isPublished: !item.isPublished,
      });
      setSelected(null);
    } catch {
      setError(true);
    }
  };
  return (
    <main className="sv-admin-page space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="sv-admin-kicker">{t("eyebrow")}</p>
          <h1 className="text-3xl font-semibold">{t("media.title")}</h1>
          <p className="text-muted">{t("media.description")}</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/genres" className="sv-admin-secondary">
            {t("media.manageGenres")}
          </Link>
          <Link to="/admin/media/new" className="sv-admin-primary">
            {t("media.create")}
          </Link>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          className="sv-admin-input min-w-48 flex-1"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("media.search")}
          aria-label={t("media.search")}
        />
        <select
          className="sv-admin-input"
          value={type}
          onChange={(event) => setType(event.target.value as MediaType | "all")}
          aria-label={t("media.typeFilter")}
        >
          <option value="all">{t("media.allTypes")}</option>
          <option value={MediaType.Movie}>{t("media.movie")}</option>
          <option value={MediaType.Series}>{t("media.series")}</option>
        </select>
      </div>
      {error && (
        <p role="alert" className="text-red-500">
          {t("media.actionError")}
        </p>
      )}
      {media.isPending ? (
        <p>{t("media.loading")}</p>
      ) : media.isError ? (
        <p role="alert">{t("media.loadError")}</p>
      ) : (
        <AdminTable
          id="media"
          data={filtered}
          columns={columns}
          onOpen={(item) => {
            setSelected(item);
            setSlug(item.slug);
          }}
          bulkActions={(rows, clear) => (
            <>
              <button
                type="button"
                className="sv-admin-secondary"
                onClick={() =>
                  void Promise.all(
                    rows.map((item) =>
                      publish.mutateAsync({ id: item.id, isPublished: true }),
                    ),
                  ).then(clear)
                }
              >
                {t("media.publish")}
              </button>
              <button
                type="button"
                className="sv-admin-danger"
                onClick={() => void deleteRows(rows, clear)}
              >
                {t("media.delete")}
              </button>
            </>
          )}
        />
      )}
      {selected && (
        <div
          className="sv-admin-drawer-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={t("media.edit")}
            className="sv-admin-drawer"
            onKeyDown={(event) => {
              if (event.key === "Escape") setSelected(null);
            }}
          >
            <button
              className="float-right"
              type="button"
              autoFocus
              aria-label={t("users.close")}
              onClick={() => setSelected(null)}
            >
              ×
            </button>
            <h2 className="text-xl font-semibold">{title(selected)}</h2>
            <label className="mt-6 block">
              {t("media.slug")}
              <input
                className="sv-admin-input mt-2 w-full"
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
              />
            </label>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="sv-admin-primary"
                onClick={async () => {
                  try {
                    await update.mutateAsync({
                      id: selected.id,
                      value: { slug },
                    });
                    setSelected(null);
                  } catch {
                    setError(true);
                  }
                }}
              >
                {t("media.save")}
              </button>
              <button
                type="button"
                className="sv-admin-secondary"
                onClick={() => void toggle(selected)}
              >
                {selected.isPublished
                  ? t("media.unpublish")
                  : t("media.publish")}
              </button>
              <Link
                to={`/admin/media/${selected.id}`}
                className="sv-admin-secondary"
              >
                {t("media.editTitle")}
              </Link>
              <button
                type="button"
                className="sv-admin-danger"
                onClick={() => void deleteRows([selected])}
              >
                {t("media.delete")}
              </button>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
