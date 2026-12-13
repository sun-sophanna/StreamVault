import { useEffect, useState } from "react";
import { UserLocale } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ConfirmDialog, TypedConfirmDialog } from "../../components/admin/ConfirmDialog";
import { adminToast } from "../../components/admin/toast";
import { Button } from "../../components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "../../components/ui/avatar";
import { Input } from "../../components/ui/input";
import { DatePicker } from "../../components/ui/date-picker";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../../components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import type { AdminUser } from "./api/workspaceApi";
import { avatarUrl } from "../catalog/catalogUtils";
import { useAuth } from "../auth/AuthProvider";
import { useAdminRoles } from "./api/rolesHooks";
import { useAdminUserActivity, useAdminUserSessions, useAdminWatchHistory, useStatusMutation, useUserMutation, useUsersAction } from "./api/usersHooks";
import { usersApi } from "./api/usersApi";

export function UserDrawer({ user, onClose, onChange }: { user: AdminUser | null; onClose: () => void; onChange: (user: AdminUser | null) => void }) {
  const { t, i18n } = useTranslation("admin");
  const { user: currentUser } = useAuth();
  const roles = useAdminRoles();
  const edit = useUserMutation();
  const changeStatus = useStatusMutation();
  const action = useUsersAction();
  const sessions = useAdminUserSessions(user?.id ?? null);
  const activity = useAdminUserActivity(user?.id ?? null);
  const history = useAdminWatchHistory(user?.id ?? null);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarId, setAvatarId] = useState("");
  const [locale, setLocale] = useState<UserLocale>(UserLocale.Khmer);
  const [roleId, setRoleId] = useState("");
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState("");
  const [telegramId, setTelegramId] = useState("");
  useEffect(() => {
    setDisplayName(user?.displayName ?? ""); setPhone(user?.phone ?? ""); setAvatarId(user?.avatarFileId ?? "");
    setLocale(user?.locale === "en" ? UserLocale.English : UserLocale.Khmer);
    setRoleId(user?.roleId ?? ""); setReason(user?.statusReason ?? "");
    setUntil(user?.statusUntil?.slice(0, 10) ?? ""); setTelegramId(user?.telegramUserId ?? "");
  }, [user?.id]);
  const date = (value: string | null) => value ? new Intl.DateTimeFormat(i18n.language.startsWith("en") ? "en-US" : "km-KH", { dateStyle: "medium" }).format(new Date(value)) : t("usersManage.never");
  const run = async (work: () => Promise<unknown>, after?: () => void) => {
    try { await action.mutateAsync(work); after?.(); adminToast.success(); }
    catch { adminToast.error(); }
  };
  const saveProfile = async () => {
    if (!user) return;
    try { onChange(await edit.mutateAsync({ id: user.id, changes: { displayName, phone, avatarFileId: avatarId || null, locale } })); adminToast.success(); }
    catch { adminToast.error(); }
  };
  const saveRole = async () => {
    if (!user || !roleId) return;
    try { onChange(await edit.mutateAsync({ id: user.id, changes: { roleId } })); adminToast.success(); }
    catch { adminToast.error(); }
  };
  const setStatus = async (status: AdminUser["status"]) => {
    if (!user) return;
    onChange(await changeStatus.mutateAsync({ id: user.id, status, reason: reason || undefined, until: until || undefined }));
    adminToast.success();
  };
  return <Sheet open={Boolean(user)} onOpenChange={(open) => { if (!open) onClose(); }}>
    <SheetContent className="overflow-y-auto p-5" style={{ width: "100%", maxWidth: "42rem" }} showCloseButton>
      <SheetHeader className="p-0"><SheetTitle>{user?.displayName || user?.email}</SheetTitle>
        <SheetDescription>{user?.email}</SheetDescription></SheetHeader>
      {user && <Tabs defaultValue="profile" className="mt-5">
        <TabsList className="w-full">
          <TabsTrigger value="profile">{t("usersManage.tabs.profile")}</TabsTrigger>
          <TabsTrigger value="role">{t("usersManage.tabs.role")}</TabsTrigger>
          <TabsTrigger value="security">{t("usersManage.tabs.security")}</TabsTrigger>
          <TabsTrigger value="activity">{t("usersManage.tabs.activity")}</TabsTrigger>
          <TabsTrigger value="history">{t("usersManage.tabs.history")}</TabsTrigger>
        </TabsList>
        <TabsContent value="profile" className="space-y-4 pt-5">
          <Avatar className="size-16"><AvatarImage src={user.avatarFileId ? avatarUrl(user.avatarFileId) : undefined} /><AvatarFallback>{(user.displayName || user.email).charAt(0).toUpperCase()}</AvatarFallback></Avatar>
          <label className="block space-y-1"><Label>{t("usersManage.name")}</Label><Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
          <label className="block space-y-1"><Label>{t("usersManage.avatarFileId")}</Label><Input value={avatarId} onChange={(event) => setAvatarId(event.target.value)} /></label>
          <label className="block space-y-1"><Label>{t("usersManage.phone")}</Label><Input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <div className="space-y-1"><Label>{t("usersManage.language")}</Label>
            <Select value={locale} onValueChange={(value) => { if (value) setLocale(value); }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value={UserLocale.Khmer}>{t("usersManage.khmer")}</SelectItem><SelectItem value={UserLocale.English}>{t("usersManage.english")}</SelectItem></SelectContent></Select></div>
          <p className="text-sm text-muted-foreground">{t("usersManage.created", { date: date(user.createdAt) })}</p>
          <Button disabled={edit.isPending} onClick={() => void saveProfile()}>{t("usersManage.save")}</Button>
        </TabsContent>
        <TabsContent value="role" className="space-y-4 pt-5">
          <div className="space-y-1"><Label>{t("users.role")}</Label>
            <Select value={roleId} onValueChange={(value) => { if (value) setRoleId(value); }}><SelectTrigger className="w-full"><SelectValue placeholder={t("usersManage.chooseRole")} /></SelectTrigger>
              <SelectContent>{roles.data?.map((role) => <SelectItem key={role.id} value={role.id}>{role.name}</SelectItem>)}</SelectContent></Select></div>
          <p className="text-sm text-muted-foreground">{roles.data?.find((role) => role.id === roleId)?.permissions.join(" · ")}</p>
          <Button onClick={() => void saveRole()} disabled={!roleId || edit.isPending || user.id === currentUser?.id}>{t("usersManage.save")}</Button>
        </TabsContent>
        <TabsContent value="security" className="space-y-5 pt-5">
          <section className="space-y-2"><h3 className="font-semibold">{t("usersManage.sessions")}</h3>
            {sessions.isPending ? <p>{t("media.loading")}</p> : sessions.isError ? <Button onClick={() => void sessions.refetch()}>{t("adminComponents.retry")}</Button> : sessions.data?.length ?
              sessions.data.map((session) => <div key={session.id} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <span className="min-w-0 truncate">{session.userAgent || t("usersManage.unknownDevice")} · {date(session.lastUsedAt || session.createdAt)}</span>
                {!session.revokedAt && <Button size="sm" variant="outline" onClick={() => void run(() => usersApi.revokeSession(user.id, session.id).then(() => sessions.refetch()))}>{t("usersManage.signOut")}</Button>}
              </div>) : <p className="text-sm text-muted-foreground">{t("workspace.empty")}</p>}
          </section>
          <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => void run(() => usersApi.resetPassword(user.id))}>{t("usersManage.resetPassword")}</Button>
            <ConfirmDialog trigger={<Button variant="outline">{t("usersManage.forceLogout")}</Button>} title={t("usersManage.forceLogout")} description={t("usersManage.forceLogoutConfirm")}
              onConfirm={() => run(() => usersApi.forceLogout(user.id))} /></div>
          <section className="space-y-2"><h3 className="font-semibold">{t("usersManage.telegram")}</h3>
            <div className="flex gap-2"><Input value={telegramId} onChange={(event) => setTelegramId(event.target.value)} placeholder={t("usersManage.telegramId")} />
              <Button variant="outline" disabled={!telegramId.trim()} onClick={() => void run(() => usersApi.linkTelegram(user.id, telegramId), () => onChange({ ...user, telegramUserId: telegramId }))}>{t("usersManage.link")}</Button></div>
            {user.telegramUserId && <Button size="sm" variant="ghost" onClick={() => void run(() => usersApi.unlinkTelegram(user.id), () => { onChange({ ...user, telegramUserId: null }); setTelegramId(""); })}>{t("usersManage.unlink")}</Button>}
          </section>
          <section className="space-y-2"><h3 className="font-semibold">{t("users.status")}</h3>
            <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t("usersManage.reason")} />
            <DatePicker value={until} onChange={setUntil} label={t("usersManage.until")} />
            <div className="flex flex-wrap gap-2">
              {user.status !== "active" && <ConfirmDialog trigger={<Button variant="outline" disabled={user.id === currentUser?.id}>{t("usersManage.activate")}</Button>} title={t("usersManage.activate")} description={t("usersManage.statusConfirm")}
                onConfirm={() => setStatus("active")} />}
              <ConfirmDialog trigger={<Button variant="outline" disabled={user.id === currentUser?.id}>{t("usersManage.suspend")}</Button>} title={t("usersManage.suspend")} description={t("usersManage.statusConfirm")}
                onConfirm={() => setStatus("suspended")} />
              <ConfirmDialog trigger={<Button variant="destructive" disabled={user.id === currentUser?.id}>{t("usersManage.ban")}</Button>} title={t("usersManage.ban")} description={t("usersManage.statusConfirm")} destructive
                onConfirm={() => setStatus("banned")} />
            </div>
          </section>
          <TypedConfirmDialog trigger={<Button variant="destructive" disabled={user.id === currentUser?.id}>{t("users.delete")}</Button>} title={t("users.delete")}
            description={t("usersManage.deleteConfirm")} confirmation={user.email}
            onConfirm={async () => { await action.mutateAsync(() => usersApi.remove(user.id, true)); onClose(); adminToast.success(); }} />
        </TabsContent>
        <TabsContent value="activity" className="space-y-2 pt-5">
          {activity.isPending ? <p>{t("media.loading")}</p> : activity.isError ? <Button onClick={() => void activity.refetch()}>{t("adminComponents.retry")}</Button> : activity.data?.length ?
            activity.data.map((entry) => <p key={entry.id} className="border-b py-2 text-sm">{entry.action} · {date(entry.createdAt)}</p>) : <p>{t("workspace.empty")}</p>}
        </TabsContent>
        <TabsContent value="history" className="space-y-2 pt-5">
          {history.isPending ? <p>{t("media.loading")}</p> : history.isError ? <Button onClick={() => void history.refetch()}>{t("adminComponents.retry")}</Button> : history.data?.length ?
            history.data.map((entry) => <div key={entry.id} className="border-b py-2 text-sm"><Link to={`/title/${entry.slug}`} className="font-medium text-primary hover:underline">{entry.title || entry.slug}</Link>
              <p className="text-muted-foreground">{date(entry.updatedAt)} · {t("usersManage.position", { seconds: entry.positionSec })}</p></div>) : <p>{t("workspace.empty")}</p>}
        </TabsContent>
      </Tabs>}
    </SheetContent>
  </Sheet>;
}
