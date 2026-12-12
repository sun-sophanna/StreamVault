import { useState } from "react";
import { PERMISSIONS, type Permission } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { PageHeader } from "../../components/admin/PageHeader";
import { ConfirmDialog } from "../../components/admin/ConfirmDialog";
import { adminToast } from "../../components/admin/toast";
import { Button } from "../../components/ui/button";
import { Card, CardContent } from "../../components/ui/card";
import { Checkbox } from "../../components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Skeleton } from "../../components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../components/ui/table";
import { useAdminRoles, useCreateRole, useDeleteRole, useUpdateRole } from "./api/rolesHooks";
import type { AdminRole } from "./api/rolesApi";

export function RolesPage() {
  const { t } = useTranslation("admin");
  const roles = useAdminRoles();
  const create = useCreateRole();
  const update = useUpdateRole();
  const remove = useDeleteRole();
  const [drafts, setDrafts] = useState<Record<string, Permission[]>>({});
  const [dialog, setDialog] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [duplicate, setDuplicate] = useState<AdminRole | null>(null);
  const labels = (role: AdminRole): string => {
    if (!role.isSystem) return role.name;
    if (role.name === "admin") return t("users.roles.admin");
    if (role.name === "editor") return t("users.roles.editor");
    if (role.name === "viewer") return t("users.roles.viewer");
    return role.name;
  };
  const beginCreate = (from: AdminRole | null) => {
    setDuplicate(from);
    setName(from ? `${from.name}-copy` : "");
    setDescription(from?.description ?? "");
    setDialog(true);
  };
  const submit = async () => {
    try {
      await create.mutateAsync({ name, description, permissions: duplicate?.permissions ?? [] });
      setDialog(false);
      adminToast.success();
    } catch { adminToast.error(); }
  };
  const save = async (role: AdminRole) => {
    try {
      await update.mutateAsync({ id: role.id, permissions: drafts[role.id] ?? role.permissions });
      setDrafts((current) => { const next = { ...current }; delete next[role.id]; return next; });
      adminToast.success();
    } catch { adminToast.error(); }
  };
  const toggle = (role: AdminRole, permission: Permission, checked: boolean) => {
    setDrafts((current) => {
      const selected = current[role.id] ?? role.permissions;
      return { ...current, [role.id]: checked
        ? [...selected, permission]
        : selected.filter((item) => item !== permission) };
    });
  };
  return (
    <main className="space-y-6">
      <PageHeader title={t("adminLayout.nav.roles")} description={t("roleManagement.description")}
        actions={<Button onClick={() => beginCreate(null)}>{t("roleManagement.create")}</Button>} />
      {roles.isPending ? <Skeleton className="h-96 w-full" /> : roles.isError ? (
        <Card><CardContent className="p-6"><p>{t("adminComponents.loadError")}</p>
          <Button variant="outline" onClick={() => void roles.refetch()}>{t("adminComponents.retry")}</Button>
        </CardContent></Card>
      ) : (
        <Card><CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="min-w-44">{t("users.permission")}</TableHead>
              {roles.data?.map((role) => <TableHead key={role.id} className="min-w-36 text-center">
                <div className="font-semibold">{labels(role)}</div>
                <div className="text-xs font-normal text-muted-foreground">{t("roleManagement.userCount", { count: role.userCount })}</div>
              </TableHead>)}
            </TableRow></TableHeader>
            <TableBody>{PERMISSIONS.map((permission) => <TableRow key={permission}>
              <TableCell>{t(`roleManagement.permissions.${permission}`)}</TableCell>
              {roles.data?.map((role) => <TableCell key={role.id} className="text-center">
                <Checkbox className="mx-auto" checked={(drafts[role.id] ?? role.permissions).includes(permission)}
                  disabled={role.isSystem} aria-label={`${labels(role)}: ${t(`roleManagement.permissions.${permission}`)}`}
                  onCheckedChange={(checked) => toggle(role, permission, checked === true)} />
              </TableCell>)}
            </TableRow>)}</TableBody>
          </Table>
        </CardContent></Card>
      )}
      <div className="flex flex-wrap gap-3">{roles.data?.map((role) => <div key={role.id} className="flex items-center gap-2">
        {!role.isSystem && drafts[role.id] && <Button size="sm" onClick={() => void save(role)} disabled={update.isPending}>
          {t("roleManagement.save", { name: labels(role) })}</Button>}
        <Button size="sm" variant="outline" onClick={() => beginCreate(role)}>{t("roleManagement.duplicate", { name: labels(role) })}</Button>
        {!role.isSystem && <ConfirmDialog trigger={<Button size="sm" variant="destructive" disabled={role.userCount > 0}>{t("users.delete")}</Button>}
          title={t("users.delete")} description={t("roleManagement.deleteConfirm", { name: labels(role) })} destructive
          onConfirm={async () => { await remove.mutateAsync(role.id); adminToast.success(); }} />}
      </div>)}</div>
      <Dialog open={dialog} onOpenChange={setDialog}><DialogContent>
        <DialogHeader><DialogTitle>{duplicate ? t("roleManagement.duplicateTitle") : t("roleManagement.create")}</DialogTitle>
          <DialogDescription>{t("roleManagement.createDescription")}</DialogDescription></DialogHeader>
        <label className="space-y-1 text-sm">{t("roleManagement.name")}
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder={t("roleManagement.namePlaceholder")} /></label>
        <label className="space-y-1 text-sm">{t("roleManagement.roleDescription")}
          <Input value={description} onChange={(event) => setDescription(event.target.value)} placeholder={t("roleManagement.descriptionPlaceholder")} /></label>
        <Button onClick={() => void submit()} disabled={!name.trim() || create.isPending}>{t("roleManagement.create")}</Button>
      </DialogContent></Dialog>
    </main>
  );
}
