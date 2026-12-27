import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Navigate, useNavigate } from "react-router-dom";
import { adminToast } from "../../components/admin/toast";
import { Avatar, AvatarFallback, AvatarImage } from "../../components/ui/avatar";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Checkbox } from "../../components/ui/checkbox";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { useTheme } from "../settings/ThemeProvider";
import { avatarUrl } from "../catalog/catalogUtils";
import { languageStorageKey } from "../../i18n";
import { useAuth } from "./AuthProvider";
import { accountApi } from "./api/accountApi";
import { useAccountSessions, useRevokeAccountSession, useUpdateAccount } from "./api/accountHooks";
import { meQueryKey } from "./api/useMeQuery";
import { TelegramLoginWidget } from "./TelegramLoginWidget";
import { usePlatform } from "../../platform";
import { api } from "../../lib/apiClient";

export function AccountPage() {
  const platform = usePlatform();
  const { t, i18n } = useTranslation("account");
  const { user, status, logout } = useAuth();
  const { mode, setMode } = useTheme();
  const navigate = useNavigate();
  const client = useQueryClient();
  const update = useUpdateAccount();
  const sessions = useAccountSessions();
  const revoke = useRevokeAccountSession();
  const [name, setName] = useState(user?.displayName ?? "");
  const [locale, setLocale] = useState<"km" | "en">(user?.locale === "en" ? "en" : "km");
  const [theme, setTheme] = useState<"system" | "light" | "dark">(user?.theme ?? mode);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [linkCode, setLinkCode] = useState("");
  const [notifyNewEpisodes, setNotifyNewEpisodes] = useState(Boolean(user?.notifyNewEpisodes));
  useEffect(() => { setName(user?.displayName ?? ""); setLocale(user?.locale === "en" ? "en" : "km"); setTheme(user?.theme ?? mode); setNotifyNewEpisodes(Boolean(user?.notifyNewEpisodes)); }, [user?.id]);
  const save = async () => {
    try { await update.mutateAsync({ displayName: name, locale, theme });
      setMode(theme); localStorage.setItem(languageStorageKey, locale); await i18n.changeLanguage(locale); adminToast.success();
    } catch { adminToast.error(); }
  };
  const changePassword = async () => {
    try { await accountApi.changePassword(currentPassword, newPassword); setCurrentPassword(""); setNewPassword("");
      await client.invalidateQueries({ queryKey: meQueryKey }); adminToast.success();
    } catch { adminToast.error(); }
  };
  const deleteAccount = async () => {
    try { await accountApi.deleteAccount(deletePassword); setDeleteOpen(false); await logout(); navigate("/"); }
    catch { adminToast.error(); }
  };
  const unlink = async () => {
    try { await accountApi.unlinkTelegram(); await client.invalidateQueries({ queryKey: meQueryKey }); adminToast.success(); }
    catch { adminToast.error(); }
  };
  const generateCode = async () => {
    try { const result = await accountApi.telegramCode(); setLinkCode(result.code); }
    catch { adminToast.error(); }
  };
  const uploadAvatar = async (file: File | undefined) => {
    if (!file) return;
    try { await accountApi.uploadAvatar(file); await client.invalidateQueries({ queryKey: meQueryKey }); adminToast.success(); }
    catch { adminToast.error(); }
  };
  const deleteAvatar = async () => {
    try { await accountApi.deleteAvatar(); await client.invalidateQueries({ queryKey: meQueryKey }); adminToast.success(); }
    catch { adminToast.error(); }
  };
  if (status === "loading") return <main className="mx-auto max-w-5xl px-5 py-12">{t("loading")}</main>;
  if (!user) return <Navigate to="/login" replace state={{ from: "/account" }} />;
  return <main className="mx-auto max-w-5xl space-y-6 px-5 py-8 sm:px-8">
    <div><h1 className="text-3xl font-bold">{t("title")}</h1><p className="text-muted-foreground">{t("description")}</p></div>
    <div className="grid gap-5 md:grid-cols-2">
      <Card><CardHeader><CardTitle>{t("profile")}</CardTitle></CardHeader><CardContent className="space-y-4">
        <Avatar className="size-16"><AvatarImage src={user.avatarFileId ? avatarUrl(user.avatarFileId) : undefined} /><AvatarFallback>{(user.displayName || user.email).charAt(0).toUpperCase()}</AvatarFallback></Avatar>
        <p className="text-sm text-muted-foreground">{user.email}</p>
        <label className="block space-y-1"><Label>{t("name")}</Label><Input value={name} onChange={(event) => setName(event.target.value)} placeholder={t("namePlaceholder")} /></label>
        <label className="block space-y-1"><Label>{t("avatar")}</Label><Input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void uploadAvatar(event.target.files?.[0])} /></label>
        {user.avatarFileId && <Button size="sm" variant="ghost" onClick={() => void deleteAvatar()}>{t("removeAvatar")}</Button>}
        <div className="space-y-1"><Label>{t("language")}</Label><Select value={locale} onValueChange={(value) => { if (value === "en" || value === "km") setLocale(value); }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="km">{t("khmer")}</SelectItem><SelectItem value="en">{t("english")}</SelectItem></SelectContent></Select></div>
        <div className="space-y-1"><Label>{t("theme")}</Label><Select value={theme} onValueChange={(value) => { if (value === "system" || value === "dark" || value === "light") setTheme(value); }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="system">{t("system")}</SelectItem><SelectItem value="light">{t("light")}</SelectItem><SelectItem value="dark">{t("dark")}</SelectItem></SelectContent></Select></div>
        <Button onClick={() => void save()} disabled={update.isPending}>{t("save")}</Button>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>{t("security")}</CardTitle></CardHeader><CardContent className="space-y-4">
        {user.mustChangePassword && <p role="alert" className="rounded-lg bg-amber-500/15 p-3 text-amber-700 dark:text-amber-300">{t("mustChangePassword")}</p>}
        <label className="block space-y-1"><Label>{t("currentPassword")}</Label><Input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" /></label>
        <label className="block space-y-1"><Label>{t("newPassword")}</Label><Input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" /></label>
        <Button variant="outline" disabled={!currentPassword || newPassword.length < 8} onClick={() => void changePassword()}>{t("changePassword")}</Button>
        <div className="border-t pt-4"><h3 className="font-semibold">{t("sessions")}</h3>
          {sessions.isPending ? <p>{t("loading")}</p> : sessions.isError ? <Button onClick={() => void sessions.refetch()}>{t("retry")}</Button> : sessions.data?.length ? sessions.data.map((session) => <div key={session.id} className="mt-2 flex items-center justify-between gap-2 rounded-lg border p-2 text-sm"><span className="min-w-0 truncate">{session.userAgent || t("unknownDevice")}{session.current ? ` · ${t("current")}` : ""}</span><Button size="sm" variant="ghost" onClick={() => void revoke.mutateAsync(session.id).then(() => { if (session.current) void logout().then(() => navigate("/login")); }).catch(() => adminToast.error())}>{t("signOut")}</Button></div>) : <p className="text-sm text-muted-foreground">{t("noSessions")}</p>}
        </div>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>{t("telegram")}</CardTitle></CardHeader><CardContent className="space-y-3"><p className="text-sm text-muted-foreground">{user.telegramUserId ? t("linked", { id: user.telegramUserId }) : t("notLinked")}</p>
        {user.telegramUserId ? <Button variant="outline" onClick={() => void unlink()}>{t("unlink")}</Button> : <>
          <Button variant="outline" onClick={() => void generateCode()}>{t("generateCode")}</Button>
          {platform.isMiniApp && platform.initData ? <Button variant="outline" onClick={() => void api.post("/auth/telegram/link", { initData: platform.initData }).then(() => client.invalidateQueries({ queryKey: meQueryKey })).then(() => adminToast.success()).catch(() => adminToast.error())}>{t("telegramLinkMini")}</Button>
            : <TelegramLoginWidget mode="link" onSuccess={() => adminToast.success()} onError={() => adminToast.error()} />}
        </>}
        {linkCode && <p className="rounded-lg bg-muted p-3 font-mono text-sm">{t("linkInstructions", { code: linkCode })}</p>}
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={notifyNewEpisodes} disabled={!user.telegramUserId || update.isPending} onCheckedChange={(value) => {
          const next = value === true;
          setNotifyNewEpisodes(next);
          void update.mutateAsync({ notifyNewEpisodes: next }).then(() => adminToast.success()).catch(() => { setNotifyNewEpisodes(!next); adminToast.error(); });
        }} />{t("notifyNewEpisodes")}</label>
        <p className="text-xs text-muted-foreground">{t("notifyNewEpisodesHelp")}</p>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>{t("dangerZone")}</CardTitle></CardHeader><CardContent><p className="mb-4 text-sm text-muted-foreground">{t("deleteDescription")}</p><Button variant="destructive" onClick={() => setDeleteOpen(true)}>{t("deleteAccount")}</Button></CardContent></Card>
    </div>
    <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}><DialogContent><DialogHeader><DialogTitle>{t("deleteAccount")}</DialogTitle><DialogDescription>{t("deleteConfirm")}</DialogDescription></DialogHeader><label className="space-y-1"><Label>{t("currentPassword")}</Label><Input type="password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} /></label><Button variant="destructive" disabled={!deletePassword} onClick={() => void deleteAccount()}>{t("deleteAccount")}</Button></DialogContent></Dialog>
  </main>;
}
