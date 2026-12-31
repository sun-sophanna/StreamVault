import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, GripVertical, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/admin/PageHeader";
import { DataTable } from "../../components/admin/DataTable";
import { ConfirmDialog } from "../../components/admin/ConfirmDialog";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Checkbox } from "../../components/ui/checkbox";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Separator } from "../../components/ui/separator";
import { Badge } from "../../components/ui/badge";
import { api } from "../../lib/apiClient";
import { useAdminMedia } from "./api/hooks";

interface Collection {
  id: string;
  slug: string;
  isPublic: boolean;
  sortOrder: number;
  translations?: Array<{ locale: string; title: string }>;
  media?: Array<{ id: string }>;
  entries?: Array<{ mediaId: string }>;
}
const list = async () =>
  (await api.get<Collection[]>("/admin/catalog/collections")).data;

export function CollectionsPage() {
  const { t, i18n } = useTranslation("admin");
  const locale = i18n.language.startsWith("en") ? "en" : "km";
  const client = useQueryClient();
  const collections = useQuery({
    queryKey: ["admin-collections"],
    queryFn: list,
  });
  const media = useAdminMedia();
  const [slug, setSlug] = useState("");
  const [selected, setSelected] = useState<Collection | null>(null);
  const [titleEn, setTitleEn] = useState("");
  const [titleKm, setTitleKm] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [isPublic, setIsPublic] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [mediaSearch, setMediaSearch] = useState("");
  const [openError, setOpenError] = useState(false);
  const reset = () => {
    setSelected(null);
    setSlug("");
    setTitleEn("");
    setTitleKm("");
    setIds([]);
    setIsPublic(false);
    setMediaSearch("");
  };
  const collectionName = (item: Collection) =>
    item.translations?.find((row) => row.locale === locale)?.title ??
    item.translations?.find((row) => row.locale === "en")?.title ??
    item.slug;
  const mediaName = (item: NonNullable<typeof media.data>[number]) =>
    item.translations.find((row) => row.locale === locale)?.title ??
    item.translations.find((row) => row.locale === "en")?.title ??
    item.slug;
  const columns = useMemo<ColumnDef<Collection>[]>(
    () => [
      {
        id: "title",
        accessorFn: collectionName,
        header: t("collections.title"),
        cell: ({ row }) => (
          <span className="font-medium">{collectionName(row.original)}</span>
        ),
      },
      { accessorKey: "slug", header: t("media.slug") },
      {
        accessorKey: "isPublic",
        header: t("users.status"),
        cell: ({ row }) => (
          <Badge variant={row.original.isPublic ? "default" : "secondary"}>
            {row.original.isPublic ? t("media.published") : t("media.draft")}
          </Badge>
        ),
      },
    ],
    [t, locale],
  );
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/admin/catalog/collections/${id}`);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin-collections"] });
      reset();
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      const item =
        selected ??
        (
          await api.post<Collection>("/admin/catalog/collections", {
            slug,
            isPublic: false,
          })
        ).data;
      await api.patch(`/admin/catalog/collections/${item.id}`, { isPublic });
      const changes: Promise<unknown>[] = [
        api.put(`/admin/catalog/collections/${item.id}/translations/en`, {
          title: titleEn,
          description: "",
        }),
        api.put(`/admin/catalog/collections/${item.id}/media`, { ids }),
      ];
      if (titleKm.trim())
        changes.push(
          api.put(`/admin/catalog/collections/${item.id}/translations/km`, {
            title: titleKm.trim(),
            description: "",
          }),
        );
      await Promise.all(changes);
      return item;
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin-collections"] });
      reset();
    },
  });
  const open = async (item: Collection) => {
    setOpenError(false);
    try {
      const detail = (
        await api.get<Collection>(`/admin/catalog/collections/${item.id}`)
      ).data;
      setSelected(detail);
      setIsPublic(detail.isPublic);
      setSlug(detail.slug);
      setTitleEn(
        detail.translations?.find((row) => row.locale === "en")?.title ?? "",
      );
      setTitleKm(
        detail.translations?.find((row) => row.locale === "km")?.title ?? "",
      );
      setIds(
        detail.entries?.map((row) => row.mediaId) ??
          detail.media?.map((row) => row.id) ??
          [],
      );
    } catch {
      setOpenError(true);
    }
  };
  const move = (from: string, to: string) => {
    if (from === to) return;
    setIds((old) => {
      const next = [...old];
      const oldIndex = next.indexOf(from);
      const nextIndex = next.indexOf(to);
      if (oldIndex < 0 || nextIndex < 0) return old;
      next.splice(oldIndex, 1);
      next.splice(nextIndex, 0, from);
      return next;
    });
  };
  const visibleMedia = (media.data ?? []).filter(
    (item) =>
      !mediaSearch.trim() ||
      mediaName(item)
        .toLocaleLowerCase()
        .includes(mediaSearch.toLocaleLowerCase()) ||
      item.slug.toLocaleLowerCase().includes(mediaSearch.toLocaleLowerCase()),
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (slug.trim() && titleEn.trim()) save.mutate();
  };
  return (
    <main className="space-y-6">
      <PageHeader
        title={t("collections.title")}
        description={t("collections.help")}
        actions={
          <Button variant="outline" onClick={reset}>
            <Plus className="size-4" />
            {t("collections.create")}
          </Button>
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(340px,440px)]">
        <div className="min-w-0 space-y-3">
          {openError && (
            <p role="alert" className="text-sm text-destructive">
              {t("media.loadError")}
            </p>
          )}
          <DataTable
            data={collections.data ?? []}
            columns={columns}
            loading={collections.isPending}
            error={collections.isError}
            onRetry={() => void collections.refetch()}
            onRowClick={(item) => void open(item)}
            emptyTitle={t("workspace.empty")}
            visibilityStorageKey="streamvault:collections:columns"
          />
        </div>
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>
              {selected ? t("collections.edit") : t("collections.create")}
            </CardTitle>
            <CardDescription>{t("collections.help")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="collection-slug">{t("media.slug")}</Label>
                <Input
                  id="collection-slug"
                  value={slug}
                  disabled={Boolean(selected)}
                  onChange={(event) => setSlug(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="collection-en">{t("media.englishName")}</Label>
                <Input
                  id="collection-en"
                  value={titleEn}
                  onChange={(event) => setTitleEn(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="collection-km">{t("media.khmerName")}</Label>
                <Input
                  id="collection-km"
                  value={titleKm}
                  onChange={(event) => setTitleKm(event.target.value)}
                />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                <Label htmlFor="collection-public" className="cursor-pointer">
                  {t("collections.public")}
                </Label>
                <Switch
                  id="collection-public"
                  checked={isPublic}
                  onCheckedChange={setIsPublic}
                />
              </div>
              <Separator />
              <div className="space-y-3">
                <Label htmlFor="collection-media-search">
                  {t("collections.titles")}
                </Label>
                <Input
                  id="collection-media-search"
                  value={mediaSearch}
                  onChange={(event) => setMediaSearch(event.target.value)}
                  placeholder={t("media.search")}
                />
                <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                  {visibleMedia.map((item) => (
                    <label
                      key={item.id}
                      className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                    >
                      <Checkbox
                        checked={ids.includes(item.id)}
                        onCheckedChange={(checked) =>
                          setIds((old) =>
                            checked === true
                              ? [...new Set([...old, item.id])]
                              : old.filter((id) => id !== item.id),
                          )
                        }
                        aria-label={mediaName(item)}
                      />
                      <span className="min-w-0 truncate">
                        {mediaName(item)}
                      </span>
                    </label>
                  ))}
                  {media.isPending && (
                    <p className="px-2 py-3 text-sm text-muted-foreground">
                      {t("media.loading")}
                    </p>
                  )}
                  {media.isError && (
                    <p
                      role="alert"
                      className="px-2 py-3 text-sm text-destructive"
                    >
                      {t("media.loadError")}
                    </p>
                  )}
                  {!media.isPending &&
                    !media.isError &&
                    !visibleMedia.length && (
                      <p className="px-2 py-3 text-sm text-muted-foreground">
                        {t("workspace.empty")}
                      </p>
                    )}
                </div>
              </div>
              {ids.length > 0 && (
                <div className="space-y-2">
                  <Label>{t("collections.order")}</Label>
                  <div className="max-h-56 space-y-1 overflow-y-auto">
                    {ids.map((id, index) => {
                      const item = media.data?.find((row) => row.id === id);
                      return (
                        <div
                          key={id}
                          draggable
                          onDragStart={() => setDragged(id)}
                          onDragEnd={() => setDragged(null)}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={() => {
                            if (dragged) move(dragged, id);
                          }}
                          className="flex items-center gap-2 rounded-lg bg-muted/50 p-2"
                        >
                          <GripVertical
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1 truncate text-sm">
                            {item ? mediaName(item) : id}
                          </span>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={t("genres.moveUp")}
                            disabled={index === 0}
                            onClick={() => {
                              const before = ids[index - 1];
                              if (before) move(id, before);
                            }}
                          >
                            <ArrowUp className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={t("genres.moveDown")}
                            disabled={index === ids.length - 1}
                            onClick={() => {
                              const after = ids[index + 1];
                              if (after) move(id, after);
                            }}
                          >
                            <ArrowDown className="size-4" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {(save.isError || remove.isError) && (
                <p role="alert" className="text-sm text-destructive">
                  {t("media.actionError")}
                </p>
              )}
              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                <Button
                  type="submit"
                  disabled={!slug.trim() || !titleEn.trim() || save.isPending}
                >
                  {t("media.save")}
                </Button>
                {selected && (
                  <ConfirmDialog
                    trigger={
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={remove.isPending}
                      >
                        {t("media.delete")}
                      </Button>
                    }
                    title={t("media.delete")}
                    description={t("collections.deleteConfirm")}
                    destructive
                    onConfirm={() =>
                      remove.mutateAsync(selected.id).then(() => undefined)
                    }
                  />
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
