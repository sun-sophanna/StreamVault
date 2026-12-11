import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { ColumnDef } from "@tanstack/react-table";
import { AdminTable } from "./AdminTable";
import { useAdminTrash, useRestoreTrash } from "./api/workspaceHooks";

type TrashRow = {
  id: string;
  kind: "files" | "media";
  name: string;
  deletedAt: string;
};
export function TrashPage() {
  const { t, i18n } = useTranslation("admin");
  const trash = useAdminTrash();
  const restore = useRestoreTrash();
  const rows = useMemo<TrashRow[]>(
    () => [
      ...(trash.data?.files ?? []).map((item) => ({
        id: item.id,
        kind: "files" as const,
        name: item.name,
        deletedAt: item.deletedAt,
      })),
      ...(trash.data?.media ?? []).map((item) => ({
        id: item.id,
        kind: "media" as const,
        name: item.slug,
        deletedAt: item.deletedAt,
      })),
    ],
    [trash.data],
  );
  const columns = useMemo<ColumnDef<TrashRow>[]>(
    () => [
      { accessorKey: "name", header: t("trash.name") },
      {
        accessorKey: "kind",
        header: t("trash.type"),
        cell: ({ row }) => t(`trash.${row.original.kind}`),
      },
      {
        accessorKey: "deletedAt",
        header: t("trash.deletedAt"),
        cell: ({ row }) =>
          new Intl.DateTimeFormat(
            i18n.language.startsWith("en") ? "en-US" : "km-KH",
          ).format(new Date(row.original.deletedAt)),
      },
      {
        id: "actions",
        header: t("files.columnActions"),
        cell: ({ row }) => (
          <button
            className="sv-admin-secondary"
            type="button"
            onClick={() =>
              void restore.mutateAsync({
                kind: row.original.kind,
                id: row.original.id,
              })
            }
          >
            {t("trash.restore")}
          </button>
        ),
      },
    ],
    [t, i18n.language, restore],
  );
  return (
    <main className="sv-admin-page space-y-5">
      <div>
        <h1 className="text-3xl font-semibold">{t("trash.title")}</h1>
        <p className="text-muted">{t("trash.description")}</p>
      </div>
      {trash.isPending ? (
        <p>{t("files.loading")}</p>
      ) : trash.isError ? (
        <p role="alert">{t("files.loadError")}</p>
      ) : (
        <AdminTable
          id="trash"
          data={rows}
          columns={columns}
          bulkActions={(selected, clear) => (
            <button
              type="button"
              className="sv-admin-secondary"
              onClick={async () => {
                await Promise.all(
                  selected.map((item) =>
                    restore.mutateAsync({ kind: item.kind, id: item.id }),
                  ),
                );
                clear();
              }}
            >
              {t("trash.restoreSelected")}
            </button>
          )}
        />
      )}
    </main>
  );
}
