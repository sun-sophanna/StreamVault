import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../auth/AuthProvider";
import { AdminTable } from "./AdminTable";
import {
  useAdminUsers,
  useDeleteAdminUser,
  useUpdateAdminUser,
  useUserActivity,
} from "./api/workspaceHooks";
import type { AdminUser } from "./api/workspaceApi";
import type { ColumnDef } from "@tanstack/react-table";

export function UsersPage() {
  const { t, i18n } = useTranslation("admin");
  const { user } = useAuth();
  const users = useAdminUsers();
  const update = useUpdateAdminUser();
  const remove = useDeleteAdminUser();
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const activity = useUserActivity(selected?.id ?? null);
  const [error, setError] = useState(false);
  const columns = useMemo<ColumnDef<AdminUser>[]>(
    () => [
      { accessorKey: "email", header: t("users.email") },
      {
        accessorKey: "role",
        header: t("users.role"),
        cell: ({ row }) => t(`users.roles.${row.original.role}`),
      },
      {
        accessorKey: "disabledAt",
        header: t("users.status"),
        cell: ({ row }) =>
          row.original.disabledAt ? t("users.disabled") : t("users.active"),
      },
      {
        accessorKey: "createdAt",
        header: t("users.joined"),
        cell: ({ row }) =>
          new Intl.DateTimeFormat(
            i18n.language.startsWith("en") ? "en-US" : "km-KH",
          ).format(new Date(row.original.createdAt)),
      },
    ],
    [t, i18n.language],
  );
  const change = async (input: {
    id: string;
    role?: AdminUser["role"];
    disabled?: boolean;
  }) => {
    setError(false);
    try {
      const result = await update.mutateAsync(input);
      setSelected(result);
    } catch {
      setError(true);
    }
  };
  return (
    <main className="sv-admin-page space-y-5">
      <div>
        <h1 className="text-3xl font-semibold">{t("users.title")}</h1>
        <p className="text-muted">{t("users.description")}</p>
      </div>
      {users.isPending ? (
        <p>{t("files.loading")}</p>
      ) : users.isError ? (
        <p role="alert">{t("files.loadError")}</p>
      ) : (
        <AdminTable
          id="users"
          data={users.data ?? []}
          columns={columns}
          onOpen={setSelected}
          bulkActions={(rows, clear) => (
            <button
              type="button"
              className="sv-admin-secondary"
              onClick={async () => {
                setError(false);
                try {
                  await Promise.all(
                    rows
                      .filter((row) => row.id !== user?.id)
                      .map((row) =>
                        update.mutateAsync({ id: row.id, disabled: true }),
                      ),
                  );
                  clear();
                } catch {
                  setError(true);
                }
              }}
            >
              {t("users.disableSelected")}
            </button>
          )}
        />
      )}
      <section className="sv-admin-card">
        <h2 className="text-lg font-semibold">{t("users.permissions")}</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="sv-admin-table">
            <thead>
              <tr>
                <th>{t("users.permission")}</th>
                {(["admin", "editor", "viewer"] as const).map((role) => (
                  <th key={role}>{t(`users.roles.${role}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(["files", "catalog", "settings", "users"] as const).map(
                (item) => (
                  <tr key={item}>
                    <td>{t(`users.permissionNames.${item}`)}</td>
                    <td>✓</td>
                    <td>
                      {item === "files" || item === "catalog" ? "✓" : "—"}
                    </td>
                    <td>—</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </section>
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
            aria-label={t("users.edit")}
            className="sv-admin-drawer"
            onKeyDown={(event) => {
              if (event.key === "Escape") setSelected(null);
            }}
          >
            <button
              type="button"
              autoFocus
              className="float-right"
              onClick={() => setSelected(null)}
              aria-label={t("users.close")}
            >
              ×
            </button>
            <h2 className="text-xl font-semibold">{selected.email}</h2>
            <label className="mt-6 block">
              {t("users.role")}
              <select
                className="sv-admin-input mt-2 w-full"
                value={selected.role}
                onChange={(event) =>
                  void change({
                    id: selected.id,
                    role: event.target.value as AdminUser["role"],
                  })
                }
                disabled={selected.id === user?.id}
              >
                {(["admin", "editor", "viewer"] as const).map((role) => (
                  <option value={role} key={role}>
                    {t(`users.roles.${role}`)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="sv-admin-secondary mt-5"
              disabled={selected.id === user?.id}
              onClick={() =>
                void change({ id: selected.id, disabled: !selected.disabledAt })
              }
            >
              {selected.disabledAt ? t("users.enable") : t("users.disable")}
            </button>
            <button
              type="button"
              className="sv-admin-danger ml-2"
              disabled={selected.id === user?.id}
              onClick={async () => {
                if (!window.confirm(t("users.deleteConfirm"))) return;
                try {
                  await remove.mutateAsync(selected.id);
                  setSelected(null);
                } catch {
                  setError(true);
                }
              }}
            >
              {t("users.delete")}
            </button>
            {error && (
              <p role="alert" className="mt-3 text-red-500">
                {t("files.actionError")}
              </p>
            )}
            <h3 className="mt-8 font-semibold">{t("users.activity")}</h3>
            {activity.data?.length ? (
              <ul className="mt-3 space-y-2">
                {activity.data.map((item) => (
                  <li key={item.id} className="text-sm text-muted">
                    {item.action} · {item.entityType} ·{" "}
                    {new Intl.DateTimeFormat(
                      i18n.language.startsWith("en") ? "en-US" : "km-KH",
                    ).format(new Date(item.createdAt))}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-muted">{t("workspace.empty")}</p>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
