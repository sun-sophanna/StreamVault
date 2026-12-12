import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/admin/PageHeader";
import { DataTable } from "../../components/admin/DataTable";
import { ConfirmDialog } from "../../components/admin/ConfirmDialog";
import { StatusBadge } from "../../components/admin/StatusBadge";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { useAuth } from "../auth/AuthProvider";
import {
  useAdminUsers,
  useDeleteAdminUser,
  useUpdateAdminUser,
  useUserActivity,
} from "./api/workspaceHooks";
import type { AdminUser } from "./api/workspaceApi";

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
        cell: ({ row }) => (
          <StatusBadge
            status={row.original.disabledAt ? "disabled" : "active"}
          />
        ),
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
      setSelected(await update.mutateAsync(input));
    } catch {
      setError(true);
    }
  };
  const deleteUser = async (id: string) => {
    setError(false);
    try {
      await remove.mutateAsync(id);
      setSelected(null);
    } catch {
      setError(true);
      throw new Error(t("files.actionError"));
    }
  };
  return (
    <main className="space-y-6">
      <PageHeader
        title={t("users.title")}
        description={t("users.description")}
      />
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t("files.actionError")}</AlertDescription>
        </Alert>
      )}
      <DataTable
        data={users.data ?? []}
        columns={columns}
        loading={users.isPending}
        error={users.isError}
        onRetry={() => void users.refetch()}
        emptyTitle={t("workspace.empty")}
        visibilityStorageKey="streamvault:users:columns"
        onRowClick={setSelected}
        bulkActions={(rows, clear) => (
          <ConfirmDialog
            trigger={
              <Button size="sm" variant="destructive">
                {t("users.disableSelected")}
              </Button>
            }
            title={t("users.disableSelected")}
            description={t("users.disableSelected")}
            destructive
            onConfirm={async () => {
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
                throw new Error(t("files.actionError"));
              }
            }}
          />
        )}
      />
      <Card>
        <CardHeader>
          <CardTitle>{t("users.permissions")}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("users.permission")}</TableHead>
                {(["admin", "editor", "viewer"] as const).map((role) => (
                  <TableHead key={role}>{t(`users.roles.${role}`)}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(["files", "catalog", "settings", "users"] as const).map(
                (item) => (
                  <TableRow key={item}>
                    <TableCell>{t(`users.permissionNames.${item}`)}</TableCell>
                    <TableCell>✓</TableCell>
                    <TableCell>
                      {item === "files" || item === "catalog" ? "✓" : "—"}
                    </TableCell>
                    <TableCell>—</TableCell>
                  </TableRow>
                ),
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <Sheet
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <SheetContent showCloseButton={false} className="overflow-y-auto p-6">
          <SheetHeader className="p-0">
            <SheetTitle>{selected?.email ?? t("users.edit")}</SheetTitle>
            <SheetDescription>{t("users.edit")}</SheetDescription>
          </SheetHeader>
          {selected && (
            <div className="mt-6 space-y-5">
              <div className="space-y-2">
                <span className="text-sm font-medium">{t("users.role")}</span>
                <Select<AdminUser["role"]>
                  value={selected.role}
                  onValueChange={(role) => {
                    if (role) void change({ id: selected.id, role });
                  }}
                  disabled={selected.id === user?.id}
                >
                  <SelectTrigger
                    className="w-full"
                    aria-label={t("users.role")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["admin", "editor", "viewer"] as const).map((role) => (
                      <SelectItem key={role} value={role}>
                        {t(`users.roles.${role}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={selected.id === user?.id || update.isPending}
                  onClick={() =>
                    void change({
                      id: selected.id,
                      disabled: !selected.disabledAt,
                    })
                  }
                >
                  {selected.disabledAt ? t("users.enable") : t("users.disable")}
                </Button>
                <ConfirmDialog
                  trigger={
                    <Button
                      variant="destructive"
                      disabled={selected.id === user?.id || remove.isPending}
                    >
                      {t("users.delete")}
                    </Button>
                  }
                  title={t("users.delete")}
                  description={t("users.deleteConfirm")}
                  destructive
                  onConfirm={() => deleteUser(selected.id)}
                />
              </div>
              <section className="space-y-2">
                <h3 className="font-semibold">{t("users.activity")}</h3>
                {activity.data?.length ? (
                  <ul className="space-y-2">
                    {activity.data.map((item) => (
                      <li
                        key={item.id}
                        className="text-sm text-muted-foreground"
                      >
                        {item.action} · {item.entityType} ·{" "}
                        {new Intl.DateTimeFormat(
                          i18n.language.startsWith("en") ? "en-US" : "km-KH",
                        ).format(new Date(item.createdAt))}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {t("workspace.empty")}
                  </p>
                )}
              </section>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </main>
  );
}
