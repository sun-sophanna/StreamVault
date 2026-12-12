import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/admin/PageHeader";
import { DataTable } from "../../components/admin/DataTable";
import { StatusBadge } from "../../components/admin/StatusBadge";
import { EmptyState } from "../../components/admin/EmptyState";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";
import { useAdminDashboard, useAdminUsers } from "./api/workspaceHooks";
import { workspaceApi, type DashboardData } from "./api/workspaceApi";

export function JobsPage() {
  const { t } = useTranslation("admin");
  const dashboard = useAdminDashboard();
  const columns = useMemo<ColumnDef<DashboardData["failedJobs"][number]>[]>(
    () => [
      { accessorKey: "name", header: t("adminLayout.jobName") },
      {
        accessorKey: "status",
        header: t("users.status"),
        cell: () => <StatusBadge status="failed" />,
      },
    ],
    [t],
  );
  return (
    <main className="sv-admin-page space-y-5">
      <PageHeader
        title={t("adminLayout.nav.jobs")}
        description={t("dashboard.failedJobs")}
      />
      <DataTable
        data={dashboard.data?.failedJobs ?? []}
        columns={columns}
        loading={dashboard.isPending}
        error={dashboard.isError}
        onRetry={() => void dashboard.refetch()}
        emptyTitle={t("dashboard.noFailures")}
      />
    </main>
  );
}

export function RolesPage() {
  const { t } = useTranslation("admin");
  return (
    <main className="space-y-6">
      <PageHeader
        title={t("adminLayout.nav.roles")}
        description={t("users.permissions")}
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
                (permission) => (
                  <TableRow key={permission}>
                    <TableCell>
                      {t(`users.permissionNames.${permission}`)}
                    </TableCell>
                    <TableCell>✓</TableCell>
                    <TableCell>
                      {permission === "files" || permission === "catalog"
                        ? "✓"
                        : "—"}
                    </TableCell>
                    <TableCell>—</TableCell>
                  </TableRow>
                ),
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </main>
  );
}

export function AuditLogPage() {
  const { t, i18n } = useTranslation("admin");
  const users = useAdminUsers();
  const activities = useQueries({
    queries: (users.data ?? []).map((user) => ({
      queryKey: ["admin-users", user.id, "activity"],
      queryFn: () => workspaceApi.activity(user.id),
      staleTime: 60_000,
    })),
  });
  const rows = activities
    .flatMap((query, index) =>
      (query.data ?? []).map((item) => ({
        ...item,
        email: users.data?.[index]?.email ?? "",
      })),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);
  const locale = i18n.language.startsWith("en") ? "en-US" : "km-KH";
  return (
    <main className="sv-admin-page space-y-5">
      <PageHeader
        title={t("adminLayout.nav.audit")}
        description={t("adminLayout.auditDescription")}
      />
      {users.isPending || activities.some((query) => query.isPending) ? (
        <p role="status">{t("files.loading")}</p>
      ) : users.isError || activities.some((query) => query.isError) ? (
        <p role="alert">{t("files.loadError")}</p>
      ) : rows.length ? (
        <Card>
          <CardContent className="overflow-x-auto pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("adminLayout.actor")}</TableHead>
                  <TableHead>{t("adminLayout.action")}</TableHead>
                  <TableHead>{t("adminLayout.target")}</TableHead>
                  <TableHead>{t("adminLayout.when")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={`${row.email}:${row.id}`}>
                    <TableCell>{row.email}</TableCell>
                    <TableCell>{row.action}</TableCell>
                    <TableCell>
                      {row.entityType} {row.entityId}
                    </TableCell>
                    <TableCell>
                      {new Intl.DateTimeFormat(locale, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(row.createdAt))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        <EmptyState title={t("adminLayout.noActivity")} />
      )}
    </main>
  );
}
