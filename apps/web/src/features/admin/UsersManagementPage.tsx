import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/admin/PageHeader";
import { DataTable } from "../../components/admin/DataTable";
import { ConfirmDialog } from "../../components/admin/ConfirmDialog";
import { StatusBadge } from "../../components/admin/StatusBadge";
import { adminToast } from "../../components/admin/toast";
import { Avatar, AvatarFallback, AvatarImage } from "../../components/ui/avatar";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { DatePicker } from "../../components/ui/date-picker";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { avatarUrl } from "../catalog/catalogUtils";
import { useAuth } from "../auth/AuthProvider";
import { useAdminRoles } from "./api/rolesHooks";
import { useUsersAction, useUsersPage } from "./api/usersHooks";
import { usersApi, type UserFilters } from "./api/usersApi";
import type { AdminUser } from "./api/workspaceApi";
import { UserDrawer } from "./UserDrawer";

interface SavedView { name: string; filters: UserFilters }
const viewKey = "streamvault:users:views";
function loadViews(): SavedView[] {
  try { return JSON.parse(localStorage.getItem(viewKey) ?? "[]") as SavedView[]; }
  catch { return []; }
}

export function UsersManagementPage() {
  const { t, i18n } = useTranslation("admin");
  const { user: currentUser } = useAuth();
  const [filters, setFilters] = useState<UserFilters>({ page: 1, pageSize: 20, sort: "createdAt", order: "DESC" });
  const users = useUsersPage(filters);
  const roles = useAdminRoles();
  const action = useUsersAction();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [mode, setMode] = useState<"invite" | "create" | null>(null);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [newRoleId, setNewRoleId] = useState("");
  const [bulkRoleId, setBulkRoleId] = useState("");
  const [views, setViews] = useState(loadViews);
  const [viewName, setViewName] = useState("");
  const date = (value: string | null) => value ? new Intl.DateTimeFormat(i18n.language.startsWith("en") ? "en-US" : "km-KH", { dateStyle: "medium" }).format(new Date(value)) : t("usersManage.never");
  const setFilter = (patch: Partial<UserFilters>) => { setFilters((old) => ({ ...old, ...patch, page: 1 })); setSelectedIds([]); };
  const columns = useMemo<ColumnDef<AdminUser>[]>(() => [
    { id: "name", accessorFn: (row) => row.displayName || row.email, header: t("usersManage.name"),
      cell: ({ row }) => <div className="flex items-center gap-3"><Avatar className="size-9"><AvatarImage src={row.original.avatarFileId ? avatarUrl(row.original.avatarFileId) : undefined} /><AvatarFallback>{(row.original.displayName || row.original.email).charAt(0).toUpperCase()}</AvatarFallback></Avatar>
        <span className="min-w-0"><span className="block truncate font-medium">{row.original.displayName || row.original.email}</span><span className="block truncate text-xs text-muted-foreground">{row.original.email}</span></span></div> },
    { accessorKey: "role", header: t("users.role"), cell: ({ row }) => <Badge variant="secondary">{roles.data?.find((role) => role.id === row.original.roleId)?.name ?? row.original.role}</Badge> },
    { accessorKey: "status", header: t("users.status"), cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    { accessorKey: "createdVia", header: t("usersManage.source"), cell: ({ row }) => <Badge variant="outline">{t(`usersManage.sources.${row.original.createdVia}`)}</Badge> },
    { accessorKey: "lastLoginAt", header: t("usersManage.lastActive"), cell: ({ row }) => date(row.original.lastLoginAt) },
    { accessorKey: "createdAt", header: t("users.joined"), cell: ({ row }) => date(row.original.createdAt) },
  ], [t, roles.data, i18n.language]);
  const submit = async () => {
    if (!mode) return;
    try {
      await action.mutateAsync(() => mode === "invite"
        ? usersApi.invite({ email, displayName: displayName || undefined, roleId: newRoleId || undefined })
        : usersApi.create({ email, password, displayName: displayName || undefined, roleId: newRoleId || undefined }));
      setMode(null); setEmail(""); setDisplayName(""); setPassword(""); setNewRoleId(""); adminToast.success();
    } catch { adminToast.error(); }
  };
  const bulk = async (input: { action: "role" | "suspend" | "delete"; roleId?: string }) => {
    await action.mutateAsync(() => usersApi.bulk({ ids: selectedIds, ...input })); setSelectedIds([]); adminToast.success();
  };
  const exportCsv = async () => {
    try { const blob = await usersApi.exportCsv(filters); const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = "users.csv"; anchor.click(); URL.revokeObjectURL(url);
    } catch { adminToast.error(); }
  };
  const saveView = () => {
    if (!viewName.trim()) return;
    const next = [...views.filter((view) => view.name !== viewName.trim()), { name: viewName.trim(), filters }];
    localStorage.setItem(viewKey, JSON.stringify(next)); setViews(next); setViewName(""); adminToast.success();
  };
  const activeFilters = (["status", "createdVia", "role", "createdFrom", "createdTo", "lastLoginFrom", "lastLoginTo"] as const)
    .filter((key) => Boolean(filters[key]))
    .map((key): { key: typeof key; label: string } => {
      if (key === "status") return { key, label: t(filters.status === "suspended" ? "adminComponents.status.suspended" : filters.status === "banned" ? "adminComponents.status.banned" : "adminComponents.status.active") };
      if (key === "createdVia") return { key, label: t(filters.createdVia === "telegram" ? "usersManage.sources.telegram" : filters.createdVia === "admin" ? "usersManage.sources.admin" : filters.createdVia === "invite" ? "usersManage.sources.invite" : "usersManage.sources.email") };
      if (key === "role") return { key, label: roles.data?.find((role) => role.id === filters.role)?.name ?? filters.role ?? "" };
      return { key, label: `${t(`usersManage.filters.${key}`)}: ${filters[key]}` };
    });
  return <main className="space-y-6">
    <PageHeader title={t("users.title")} description={t("users.description")}
      actions={<div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => void exportCsv()}>{t("usersManage.export")}</Button><Button variant="outline" onClick={() => setMode("create")}>{t("usersManage.create")}</Button><Button onClick={() => setMode("invite")}>{t("usersManage.invite")}</Button></div>} />
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap gap-2">
        <Input className="min-w-48 flex-1" value={filters.search ?? ""} onChange={(event) => setFilter({ search: event.target.value })} placeholder={t("usersManage.search")} aria-label={t("usersManage.search")} />
        <Select value={filters.status ?? "all"} onValueChange={(value) => setFilter({ status: !value || value === "all" ? undefined : value })}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{t("usersManage.allStatuses")}</SelectItem><SelectItem value="active">{t("adminComponents.status.active")}</SelectItem><SelectItem value="suspended">{t("adminComponents.status.suspended")}</SelectItem><SelectItem value="banned">{t("adminComponents.status.banned")}</SelectItem></SelectContent></Select>
        <Select value={filters.createdVia ?? "all"} onValueChange={(value) => setFilter({ createdVia: !value || value === "all" ? undefined : value })}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{t("usersManage.allSources")}</SelectItem>{(["email", "telegram", "admin", "invite"] as const).map((source) => <SelectItem key={source} value={source}>{t(`usersManage.sources.${source}`)}</SelectItem>)}</SelectContent></Select>
        <Select value={filters.role ?? "all"} onValueChange={(value) => setFilter({ role: !value || value === "all" ? undefined : value })}><SelectTrigger className="w-36"><SelectValue placeholder={t("users.role")} /></SelectTrigger><SelectContent><SelectItem value="all">{t("usersManage.allRoles")}</SelectItem>{roles.data?.map((role) => <SelectItem key={role.id} value={role.id}>{role.name}</SelectItem>)}</SelectContent></Select>
        <Select value={filters.sort ?? "createdAt"} onValueChange={(value) => setFilter({ sort: value as UserFilters["sort"] })}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="createdAt">{t("users.joined")}</SelectItem><SelectItem value="lastLoginAt">{t("usersManage.lastActive")}</SelectItem><SelectItem value="email">{t("users.email")}</SelectItem><SelectItem value="displayName">{t("usersManage.name")}</SelectItem></SelectContent></Select>
      </div>
      <div className="flex flex-wrap items-end gap-2 text-sm">{(["createdFrom", "createdTo", "lastLoginFrom", "lastLoginTo"] as const).map((key) => <div key={key} className="w-44 space-y-1"><span>{t(`usersManage.filters.${key}`)}</span><DatePicker value={filters[key]} onChange={(value) => setFilter({ [key]: value || undefined })} label={t(`usersManage.filters.${key}`)} /></div>)}<Button variant="ghost" onClick={() => setFilters({ page: 1, pageSize: 20, sort: "createdAt", order: "DESC" })}>{t("usersManage.clear")}</Button></div>
      {activeFilters.length > 0 && <div className="flex flex-wrap gap-2" aria-label={t("usersManage.activeFilters")}>
        {activeFilters.map(({ key, label }) => <Button key={key} size="sm" variant="outline" onClick={() => setFilter({ [key]: undefined })} aria-label={`${t("usersManage.removeFilter")}: ${label}`}>{label} ×</Button>)}
      </div>}
      <div className="flex flex-wrap items-center gap-2"><Select onValueChange={(value) => { const view = views.find((item) => item.name === value); if (view) setFilters(view.filters); }}><SelectTrigger className="w-44"><SelectValue placeholder={t("usersManage.savedViews")} /></SelectTrigger><SelectContent>{views.map((view) => <SelectItem key={view.name} value={view.name}>{view.name}</SelectItem>)}</SelectContent></Select><Input className="w-40" value={viewName} onChange={(event) => setViewName(event.target.value)} placeholder={t("usersManage.viewName")} aria-label={t("usersManage.viewName")} /><Button variant="outline" onClick={saveView} disabled={!viewName.trim()}>{t("usersManage.saveView")}</Button></div>
    </div>
    <DataTable data={users.data?.items ?? []} columns={columns} loading={users.isPending} error={users.isError} onRetry={() => void users.refetch()} emptyTitle={t("workspace.empty")} onRowClick={setSelected} showSearch={false} showPagination={false} selectedIds={selectedIds} onSelectedIdsChange={setSelectedIds} visibilityStorageKey="streamvault:users:columns"
      bulkActions={(_rows, clear) => <div className="flex flex-wrap items-center gap-2"><Select value={bulkRoleId} onValueChange={(value) => setBulkRoleId(value ?? "")}><SelectTrigger className="w-36"><SelectValue placeholder={t("users.role")} /></SelectTrigger><SelectContent>{roles.data?.map((role) => <SelectItem key={role.id} value={role.id}>{role.name}</SelectItem>)}</SelectContent></Select><Button size="sm" variant="outline" disabled={!bulkRoleId || selectedIds.includes(currentUser?.id ?? "") || action.isPending} onClick={() => void bulk({ action: "role", roleId: bulkRoleId }).then(clear).catch(() => adminToast.error())}>{t("usersManage.changeRole")}</Button><ConfirmDialog trigger={<Button size="sm" variant="outline" disabled={selectedIds.includes(currentUser?.id ?? "") || action.isPending}>{t("usersManage.suspend")}</Button>} title={t("usersManage.suspend")} description={t("usersManage.bulkConfirm")} onConfirm={() => bulk({ action: "suspend" }).then(clear)} /><ConfirmDialog trigger={<Button size="sm" variant="destructive" disabled={selectedIds.includes(currentUser?.id ?? "") || action.isPending}>{t("users.delete")}</Button>} title={t("users.delete")} description={t("usersManage.bulkConfirm")} destructive onConfirm={() => bulk({ action: "delete" }).then(clear)} /></div>} />
    <div className="flex items-center justify-between text-sm text-muted-foreground"><span>{t("usersManage.total", { count: users.data?.total ?? 0 })}</span><div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={(filters.page ?? 1) <= 1} onClick={() => setFilters((old) => ({ ...old, page: (old.page ?? 1) - 1 }))}>{t("adminComponents.previous")}</Button><span>{t("adminComponents.page", { current: filters.page ?? 1, total: Math.max(1, Math.ceil((users.data?.total ?? 0) / (filters.pageSize ?? 20))) })}</span><Button size="sm" variant="outline" disabled={(filters.page ?? 1) * (filters.pageSize ?? 20) >= (users.data?.total ?? 0)} onClick={() => setFilters((old) => ({ ...old, page: (old.page ?? 1) + 1 }))}>{t("adminComponents.next")}</Button></div></div>
    <UserDrawer user={selected} onClose={() => setSelected(null)} onChange={setSelected} />
    <Dialog open={mode !== null} onOpenChange={(open) => { if (!open) setMode(null); }}><DialogContent><DialogHeader><DialogTitle>{mode === "invite" ? t("usersManage.invite") : t("usersManage.create")}</DialogTitle><DialogDescription>{mode === "invite" ? t("usersManage.inviteDescription") : t("usersManage.createDescription")}</DialogDescription></DialogHeader><label className="space-y-1"><Label>{t("users.email")}</Label><Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t("usersManage.emailPlaceholder")} /></label><label className="space-y-1"><Label>{t("usersManage.name")}</Label><Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder={t("usersManage.namePlaceholder")} /></label>{mode === "create" && <label className="space-y-1"><Label>{t("usersManage.temporaryPassword")}</Label><Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t("usersManage.passwordPlaceholder")} /></label>}<Select value={newRoleId} onValueChange={(value) => setNewRoleId(value ?? "")}><SelectTrigger className="w-full"><SelectValue placeholder={t("usersManage.chooseRole")} /></SelectTrigger><SelectContent>{roles.data?.map((role) => <SelectItem key={role.id} value={role.id}>{role.name}</SelectItem>)}</SelectContent></Select><Button onClick={() => void submit()} disabled={!email.includes("@") || (mode === "create" && password.length < 8) || action.isPending}>{mode === "invite" ? t("usersManage.sendInvite") : t("usersManage.create")}</Button></DialogContent></Dialog>
  </main>;
}
