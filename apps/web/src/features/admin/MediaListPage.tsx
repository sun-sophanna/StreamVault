import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MediaType, UserLocale } from "@streamvault/shared";
import type { ColumnDef } from "@tanstack/react-table";
import { PageHeader } from "../../components/admin/PageHeader";
import { DataTable } from "../../components/admin/DataTable";
import { ConfirmDialog } from "../../components/admin/ConfirmDialog";
import { StatusBadge } from "../../components/admin/StatusBadge";
import { Button } from "../../components/ui/button";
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
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../../components/ui/sheet";
import { Alert, AlertDescription } from "../../components/ui/alert";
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
        cell: ({ row }) => (
          <StatusBadge
            status={row.original.isPublished ? "success" : "pending"}
          />
        ),
      },
      {
        id: "actions",
        header: t("files.columnActions"),
        cell: ({ row }) => (
          <Button
            variant="outline"
            size="sm"
            render={<Link to={`/admin/media/${row.original.id}/edit`} />}
            onClick={(event) => event.stopPropagation()}
          >
            {t("media.edit")}
          </Button>
        ),
      },
    ],
    [t, locale],
  );
  const deleteRows = async (rows: Media[], clear?: () => void) => {
    setError(false);
    try {
      await Promise.all(rows.map((item) => remove.mutateAsync(item.id)));
      clear?.();
      setSelected(null);
    } catch {
      setError(true);
      throw new Error(t("media.actionError"));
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
    <main className="space-y-6">
      <PageHeader
        title={t("media.title")}
        description={t("media.description")}
        actions={
          <>
            <Button variant="outline" render={<Link to="/admin/genres" />}>
              {t("media.manageGenres")}
            </Button>
            <Button render={<Link to="/admin/media/new" />}>
              {t("media.create")}
            </Button>
          </>
        }
      />
      <div className="flex flex-wrap gap-2">
        <Input
          className="min-w-48 flex-1 sm:max-w-xs"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("media.search")}
          aria-label={t("media.search")}
        />
        <Select<MediaType | "all">
          value={type}
          onValueChange={(value) => setType(value as MediaType | "all")}
        >
          <SelectTrigger className="w-44" aria-label={t("media.typeFilter")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("media.allTypes")}</SelectItem>
            <SelectItem value={MediaType.Movie}>{t("media.movie")}</SelectItem>
            <SelectItem value={MediaType.Series}>
              {t("media.series")}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t("media.actionError")}</AlertDescription>
        </Alert>
      )}
      <DataTable
        data={filtered}
        columns={columns}
        loading={media.isPending}
        error={media.isError}
        onRetry={() => void media.refetch()}
        emptyTitle={t("media.empty")}
        showSearch={false}
        visibilityStorageKey="streamvault:media:columns"
        onRowClick={(item) => {
          setSelected(item);
          setSlug(item.slug);
        }}
        bulkActions={(rows, clear) => (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void Promise.all(
                  rows.map((item) =>
                    publish.mutateAsync({ id: item.id, isPublished: true }),
                  ),
                )
                  .then(clear)
                  .catch(() => setError(true))
              }
            >
              {t("media.publish")}
            </Button>
            <ConfirmDialog
              trigger={
                <Button size="sm" variant="destructive">
                  {t("media.delete")}
                </Button>
              }
              title={t("media.delete")}
              description={t("media.deleteConfirm", {
                title: rows.map(title).join(", "),
              })}
              destructive
              onConfirm={() => deleteRows(rows, clear)}
            />
          </>
        )}
      />
      <Sheet
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent
          aria-describedby={undefined}
          showCloseButton={false}
          className="overflow-y-auto p-6"
        >
          <SheetHeader className="p-0">
            <SheetTitle>
              {selected ? title(selected) : t("media.edit")}
            </SheetTitle>
            <SheetDescription>{t("media.description")}</SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="mt-6 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="media-slug">{t("media.slug")}</Label>
                <Input
                  id="media-slug"
                  value={slug}
                  onChange={(event) => setSlug(event.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={update.isPending}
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
                </Button>
                <Button
                  variant="outline"
                  disabled={publish.isPending}
                  onClick={() => void toggle(selected)}
                >
                  {selected.isPublished
                    ? t("media.unpublish")
                    : t("media.publish")}
                </Button>
                <Button
                  variant="outline"
                  render={<Link to={`/admin/media/${selected.id}/edit`} />}
                >
                  {t("media.editTitle")}
                </Button>
                <ConfirmDialog
                  trigger={
                    <Button variant="destructive" disabled={remove.isPending}>
                      {t("media.delete")}
                    </Button>
                  }
                  title={t("media.delete")}
                  description={t("media.deleteConfirm", {
                    title: title(selected),
                  })}
                  destructive
                  onConfirm={() => deleteRows([selected])}
                />
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </main>
  );
}
