import { useState, type FormEvent } from "react";
import { UserRole } from "@streamvault/shared";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "./AuthProvider";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { AuthCard } from "./AuthCard";
import { AuthField } from "./AuthField";
import { Button } from "../../components/ui/button";
import { TelegramLoginWidget } from "./TelegramLoginWidget";
import {
  authErrorKey,
  validateEmail,
  validatePassword,
  type AuthErrorKey,
  type ValidationKey,
} from "./authValidation";

interface FieldErrors {
  email?: ValidationKey;
  password?: ValidationKey;
}

export function LoginPage() {
  const { t } = useTranslation("auth");
  const { user, status, login } = useAuth();
  const { branding } = useSiteSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [requestError, setRequestError] = useState<AuthErrorKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const requestedPath = (location.state as { from?: string } | null)?.from;
  const safePath =
    requestedPath?.startsWith("/") && !requestedPath.startsWith("//")
      ? requestedPath
      : null;

  if (status === "authenticated" && user) {
    return (
      <Navigate
        to={user.mustChangePassword ? "/account" : safePath ?? (user.role === UserRole.Viewer ? "/" : "/admin")}
        replace
      />
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setRequestError(null);
    const nextErrors = {
      email: validateEmail(email),
      password: validatePassword(password),
    };
    setErrors(nextErrors);
    if (nextErrors.email || nextErrors.password) return;

    setSubmitting(true);
    try {
      const signedIn = await login({ email: email.trim(), password });
      navigate(
        signedIn.mustChangePassword ? "/account" : safePath ?? (signedIn.role === UserRole.Viewer ? "/" : "/admin"),
        { replace: true },
      );
    } catch (error) {
      setRequestError(authErrorKey(error, "login"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      eyebrow={t("login.eyebrow")}
      title={t("login.title")}
      description={t("login.description")}
      footer={
        <>
          {t("login.noAccount", { brand: branding.siteName })}{" "}
          <Link
            to="/register"
            className="sv-auth-link"
          >
            {t("login.registerLink")}
          </Link>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="sv-auth-fields"
      >
        <AuthField
          id="email"
          type="email"
          label={t("login.email")}
          placeholder={t("login.emailPlaceholder")}
          value={email}
          onChange={setEmail}
          autoComplete="email"
          error={errors.email ? t(errors.email) : undefined}
        />
        <AuthField
          id="password"
          type="password"
          label={t("login.password")}
          placeholder={t("login.passwordPlaceholder")}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          error={errors.password ? t(errors.password) : undefined}
        />
        {requestError && (
          <p
            role="alert"
            className="sv-auth-request-error"
          >
            {t(requestError)}
          </p>
        )}
        <Button
          type="submit"
          disabled={submitting}
          className="sv-auth-submit"
        >
          {t("login.submit")}
        </Button>
        <Link to="/forgot-password" className="block text-center text-sm text-primary hover:underline">{t("links.forgotPassword")}</Link>
        <TelegramLoginWidget onSuccess={() => navigate(safePath ?? "/", { replace: true })} onError={() => setRequestError("errors.generic")} />
      </form>
    </AuthCard>
  );
}
