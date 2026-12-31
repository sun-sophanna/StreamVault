import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { AuthCard } from "./AuthCard";
import { accountApi } from "./api/accountApi";

export function AccountLinkPage({ mode }: { mode: "invite" | "reset" | "request" }) {
  const { t } = useTranslation("auth");
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);
  const token = params.get("token") ?? "";
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setPending(true); setError(false);
    try {
      if (mode === "request") await accountApi.requestReset(email);
      else if (mode === "invite") await accountApi.acceptInvite(token, password);
      else await accountApi.confirmReset(token, password);
      setDone(true);
    } catch { setError(true); }
    finally { setPending(false); }
  };
  return <AuthCard eyebrow={t("links.eyebrow")} title={t(`links.${mode}.title`)} description={t(`links.${mode}.description`)}
    footer={<Link className="sv-auth-link" to="/login">{t("links.backToLogin")}</Link>}>
    {done ? <p role="status" className="text-sm">{t(`links.${mode}.success`)}</p> :
      <form onSubmit={(event) => void submit(event)} className="space-y-4">
        {mode === "request" ? <label className="block space-y-1"><Label>{t("login.email")}</Label><Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t("login.emailPlaceholder")} required /></label> :
          <label className="block space-y-1"><Label>{t("links.newPassword")}</Label><Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t("register.passwordPlaceholder")} minLength={8} required /></label>}
        {mode !== "request" && !token && <p role="alert" className="text-sm text-destructive">{t("links.missingToken")}</p>}
        {error && <p role="alert" className="text-sm text-destructive">{t("links.error")}</p>}
        <Button type="submit" className="w-full" disabled={pending || (mode !== "request" && (!token || password.length < 8))}>{t(`links.${mode}.submit`)}</Button>
      </form>}
  </AuthCard>;
}
