import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserLocale } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import {
  ArrowDown,
  ArrowUp,
  CornerDownRight,
  CornerUpLeft,
  GripVertical,
} from "lucide-react";
import { api } from "../../lib/apiClient";
import { PageHeader } from "../../components/admin/PageHeader";
import { EmptyState } from "../../components/admin/EmptyState";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Skeleton } from "../../components/ui/skeleton";
import { GenresPanel } from "./GenresPanel";
import { useAdminGenres } from "./api/hooks";
import type { Genre } from "./api/mediaApi";

function nameOf(genre: Genre, locale: UserLocale) {
  return (
    genre.translations?.find((row) => row.locale === locale)?.name ??
    genre.translations?.find((row) => row.locale === UserLocale.English)
      ?.name ??
    genre.slug
  );
}

export function GenresPage() {
  const { t, i18n } = useTranslation("admin");
  const locale = i18n.language.startsWith("en")
    ? UserLocale.English
    : UserLocale.Khmer;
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
    <main className="space-y-6">
      <PageHeader title={t("genres.title")} description={t("genres.help")} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{t("genres.structure")}</CardTitle>
            <CardDescription>{t("genres.help")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{t("media.actionError")}</AlertDescription>
              </Alert>
            )}
            {genres.isPending ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <Skeleton key={index} className="h-24 w-full" />
                ))}
              </div>
            ) : genres.isError ? (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{t("media.loadError")}</AlertDescription>
              </Alert>
            ) : !roots.length ? (
              <EmptyState title={t("workspace.empty")} />
            ) : (
              <div className="space-y-3">
                {roots.map((root, index) => {
                  const children = (genres.data ?? [])
                    .filter((item) => item.parentId === root.id)
                    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
                  return (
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
                          void update(
                            dragging,
                            source?.parentId ? root.id : null,
                            index,
                          );
                        }
                      }}
                      className="rounded-xl border border-border bg-background p-3"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <GripVertical
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">
                            {nameOf(root, locale)}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {root.slug}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("genres.moveUp")}
                            disabled={index === 0}
                            onClick={() =>
                              void update(root.id, null, index - 1)
                            }
                          >
                            <ArrowUp className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("genres.moveDown")}
                            disabled={index === roots.length - 1}
                            onClick={() =>
                              void update(root.id, null, index + 1)
                            }
                          >
                            <ArrowDown className="size-4" />
                          </Button>
                        </div>
                      </div>
                      {children.length > 0 && (
                        <div className="mt-3 space-y-2 border-l border-border pl-4">
                          {children.map((child, childIndex) => (
                            <div
                              key={child.id}
                              draggable
                              onDragStart={(event) => {
                                event.stopPropagation();
                                setDragging(child.id);
                              }}
                              onDragEnd={() => setDragging(null)}
                              onDragOver={(event) => event.preventDefault()}
                              onDrop={(event) => {
                                event.stopPropagation();
                                if (dragging && dragging !== child.id)
                                  void update(dragging, root.id, childIndex);
                              }}
                              className="flex min-w-0 items-center gap-2 rounded-lg bg-muted/40 px-2 py-2"
                            >
                              <CornerDownRight
                                className="size-4 shrink-0 text-muted-foreground"
                                aria-hidden="true"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">
                                  {nameOf(child, locale)}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {child.slug}
                                </p>
                              </div>
                              <div className="flex shrink-0 gap-0.5">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={t("genres.moveUp")}
                                  disabled={childIndex === 0}
                                  onClick={() =>
                                    void update(
                                      child.id,
                                      root.id,
                                      childIndex - 1,
                                    )
                                  }
                                >
                                  <ArrowUp className="size-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={t("genres.moveDown")}
                                  disabled={childIndex === children.length - 1}
                                  onClick={() =>
                                    void update(
                                      child.id,
                                      root.id,
                                      childIndex + 1,
                                    )
                                  }
                                >
                                  <ArrowDown className="size-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={t("genres.promote")}
                                  onClick={() =>
                                    void update(child.id, null, roots.length)
                                  }
                                >
                                  <CornerUpLeft className="size-4" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        className="mt-3 w-full rounded-lg border border-dashed border-border px-3 py-2 text-left text-xs text-muted-foreground hover:border-primary/50 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.stopPropagation();
                          if (dragging) void update(dragging, root.id, 0);
                        }}
                      >
                        {t("genres.dropSubgenre")}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
        <GenresPanel />
      </div>
    </main>
  );
}
