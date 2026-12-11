import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "../../lib/apiClient";
import { useAdminMedia } from "./api/hooks";
import { AdminTable } from "./AdminTable";
import type { ColumnDef } from "@tanstack/react-table";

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
  const { t } = useTranslation("admin");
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
  const columns = useMemo<ColumnDef<Collection>[]>(
    () => [
      { accessorKey: "slug", header: t("media.slug") },
      {
        accessorKey: "isPublic",
        header: t("users.status"),
        cell: ({ row }) =>
          row.original.isPublic ? t("media.published") : t("media.draft"),
      },
    ],
    [t],
  );
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/admin/catalog/collections/${id}`);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin-collections"] });
      setSelected(null);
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
      setSelected(null);
      setSlug("");
      setTitleEn("");
      setTitleKm("");
      setIds([]);
      setIsPublic(false);
    },
  });
  const open = async (item: Collection) => {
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
  };
  return (
    <main className="sv-admin-page space-y-5">
      <div>
        <h1 className="text-3xl font-semibold">{t("collections.title")}</h1>
        <p className="text-muted">{t("collections.help")}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <AdminTable
          id="collections"
          data={collections.data ?? []}
          columns={columns}
          onOpen={(item) => void open(item)}
        />
        <section className="sv-admin-card space-y-3">
          <h2 className="text-lg font-semibold">
            {selected ? t("collections.edit") : t("collections.create")}
          </h2>
          <label className="block">
            {t("media.slug")}
            <input
              className="sv-admin-input mt-1 w-full"
              value={slug}
              disabled={Boolean(selected)}
              onChange={(event) => setSlug(event.target.value)}
            />
          </label>
          <label className="block">
            {t("media.englishName")}
            <input
              className="sv-admin-input mt-1 w-full"
              value={titleEn}
              onChange={(event) => setTitleEn(event.target.value)}
            />
          </label>
          <label className="block">
            {t("media.khmerName")}
            <input
              className="sv-admin-input mt-1 w-full"
              value={titleKm}
              onChange={(event) => setTitleKm(event.target.value)}
            />
          </label>
          <p className="font-semibold">{t("collections.titles")}</p>
          <div className="max-h-48 overflow-y-auto">
            {media.data?.map((item) => (
              <label key={item.id} className="block p-1">
                <input
                  type="checkbox"
                  checked={ids.includes(item.id)}
                  onChange={(event) =>
                    setIds(
                      event.target.checked
                        ? [...ids, item.id]
                        : ids.filter((id) => id !== item.id),
                    )
                  }
                />{" "}
                {item.translations[0]?.title ?? item.slug}
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(event) => setIsPublic(event.target.checked)}
            />{" "}
            {t("collections.public")}
          </label>
          {ids.length > 0 && (
            <div className="space-y-1">
              <p className="font-semibold">{t("collections.order")}</p>
              {ids.map((id, index) => {
                const item = media.data?.find((row) => row.id === id);
                return (
                  <div
                    key={id}
                    draggable
                    onDragStart={() => setDragged(id)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => {
                      if (!dragged || dragged === id) return;
                      const next = [...ids];
                      next.splice(next.indexOf(dragged), 1);
                      next.splice(index, 0, dragged);
                      setIds(next);
                    }}
                    className="flex items-center justify-between rounded-lg bg-[var(--sv-surface-raised)] p-2"
                  >
                    <span>
                      ☰ {item?.translations[0]?.title ?? item?.slug ?? id}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        className="sv-admin-secondary"
                        aria-label={t("genres.moveUp")}
                        disabled={index === 0}
                        onClick={() => {
                          const next = [...ids];
                          [next[index - 1], next[index]] = [
                            next[index]!,
                            next[index - 1]!,
                          ];
                          setIds(next);
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="sv-admin-secondary"
                        aria-label={t("genres.moveDown")}
                        disabled={index === ids.length - 1}
                        onClick={() => {
                          const next = [...ids];
                          [next[index + 1], next[index]] = [
                            next[index]!,
                            next[index + 1]!,
                          ];
                          setIds(next);
                        }}
                      >
                        ↓
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <button
            type="button"
            className="sv-admin-primary"
            disabled={!slug || !titleEn || save.isPending}
            onClick={() => void save.mutateAsync()}
          >
            {t("media.save")}
          </button>
          {selected && (
            <button
              type="button"
              className="sv-admin-danger ml-2"
              onClick={() => {
                if (window.confirm(t("collections.deleteConfirm")))
                  void remove.mutateAsync(selected.id);
              }}
            >
              {t("media.delete")}
            </button>
          )}
          {save.isError && (
            <p role="alert" className="text-red-500">
              {t("media.actionError")}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
