import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "../../lib/apiClient";
import { useQueryClient } from "@tanstack/react-query";
import { GenresPanel } from "./GenresPanel";
import { useAdminGenres } from "./api/hooks";

export function GenresPage() {
  const { t } = useTranslation("admin");
  const genres = useAdminGenres();
  const client = useQueryClient();
  const [dragging, setDragging] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const update = async (
    id: string,
    parentId: string | null,
    sortOrder: number,
  ) => {
    setError(false);
    try {
      const all = genres.data ?? [];
      if (parentId && all.some((item) => item.parentId === id))
        throw new Error("Cannot nest a parent genre");
      const siblings = all
        .filter((item) => item.parentId === parentId && item.id !== id)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      const moved = all.find((item) => item.id === id);
      if (!moved) return;
      siblings.splice(
        Math.max(0, Math.min(sortOrder, siblings.length)),
        0,
        moved,
      );
      await Promise.all(
        siblings.map((item, position) =>
          api.patch(`/admin/catalog/genres/${item.id}`, {
            parentId,
            sortOrder: position,
          }),
        ),
      );
      await client.invalidateQueries({ queryKey: ["admin-genres"] });
    } catch {
      setError(true);
    }
  };
  const roots = (genres.data ?? [])
    .filter((item) => !item.parentId)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  return (
    <main className="sv-admin-page space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">{t("genres.title")}</h1>
        <p className="text-muted">{t("genres.help")}</p>
      </div>
      <section className="sv-admin-card space-y-2">
        {roots.map((root, index) => (
          <div
            key={root.id}
            draggable
            onDragStart={() => setDragging(root.id)}
            onDragEnd={() => setDragging(null)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (dragging && dragging !== root.id) {
                const source = genres.data?.find(
                  (item) => item.id === dragging,
                );
                void update(dragging, source?.parentId ? root.id : null, index);
              }
            }}
            className="rounded-xl border border-[var(--sv-border)] p-3"
          >
            <div className="flex items-center justify-between">
              <strong>☰ {root.translations?.[0]?.name ?? root.slug}</strong>
              <div className="flex gap-1">
                <button
                  type="button"
                  className="sv-admin-secondary"
                  aria-label={t("genres.moveUp")}
                  disabled={index === 0}
                  onClick={() => void update(root.id, null, index - 1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="sv-admin-secondary"
                  aria-label={t("genres.moveDown")}
                  disabled={index === roots.length - 1}
                  onClick={() => void update(root.id, null, index + 1)}
                >
                  ↓
                </button>
              </div>
            </div>
            <div className="ml-5 mt-2 space-y-2">
              {(genres.data ?? [])
                .filter((item) => item.parentId === root.id)
                .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
                .map((child, childIndex, siblings) => (
                  <div
                    key={child.id}
                    draggable
                    onDragStart={(event) => {
                      event.stopPropagation();
                      setDragging(child.id);
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.stopPropagation();
                      if (dragging && dragging !== child.id)
                        void update(dragging, root.id, childIndex);
                    }}
                    className="flex justify-between rounded-lg bg-[var(--sv-surface-raised)] px-3 py-2"
                  >
                    <span>↳ {child.translations?.[0]?.name ?? child.slug}</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        className="sv-admin-secondary"
                        aria-label={t("genres.moveUp")}
                        disabled={childIndex === 0}
                        onClick={() =>
                          void update(child.id, root.id, childIndex - 1)
                        }
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="sv-admin-secondary"
                        aria-label={t("genres.moveDown")}
                        disabled={childIndex === siblings.length - 1}
                        onClick={() =>
                          void update(child.id, root.id, childIndex + 1)
                        }
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="sv-admin-secondary"
                        onClick={() =>
                          void update(child.id, null, roots.length)
                        }
                      >
                        {t("genres.promote")}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
            <button
              type="button"
              className="mt-2 text-sm text-accent"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.stopPropagation();
                if (dragging) void update(dragging, root.id, 0);
              }}
            >
              {t("genres.dropSubgenre")}
            </button>
          </div>
        ))}
        {!roots.length && <p className="text-muted">{t("workspace.empty")}</p>}
        {error && (
          <p role="alert" className="text-red-500">
            {t("media.actionError")}
          </p>
        )}
      </section>
      <GenresPanel />
    </main>
  );
}
