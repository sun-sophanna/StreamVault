import { useState, type FormEvent } from "react";
import { UserLocale } from "@streamvault/shared";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "./AuthProvider";
import { AuthCard } from "./AuthCard";
import { AuthField } from "./AuthField";
import { Button } from "../../components/ui/button";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { authReturnPath } from "./authReturnPath";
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
  confirmPassword?: ValidationKey;
}

export function RegisterPage() {
  const { t, i18n } = useTranslation("auth");
  const { user, status, register } = useAuth();
  const { access, branding } = useSiteSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const safePath = authReturnPath(new URLSearchParams(location.search).get("returnTo"));
  const loginPath = safePath ? `/login?returnTo=${encodeURIComponent(safePath)}` : "/login";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [requestError, setRequestError] = useState<AuthErrorKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === "authenticated" && user) {
    return (
      <Navigate to={safePath ?? "/"} replace />
    );
  }

  if (!access.registrationOpen)
    return (
      <AuthCard
        eyebrow={t("register.eyebrow", { brand: branding.siteName })}
        title={t("register.closedTitle")}
        description={t("register.closedDescription")}
        footer={
          <Link
            to={loginPath}
            className="sv-auth-link"
          >
            {t("register.loginLink")}
          </Link>
        }
      >
        {null}
      </AuthCard>
    );

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setRequestError(null);
    const nextErrors: FieldErrors = {
      email: validateEmail(email),
      password: validatePassword(password),
      confirmPassword: !confirmPassword
        ? "validation.confirmRequired"
        : confirmPassword !== password
          ? "validation.passwordMismatch"
          : undefined,
    };
    setErrors(nextErrors);
    if (nextErrors.email || nextErrors.password || nextErrors.confirmPassword) {
      return;
    }

    setSubmitting(true);
    try {
      const signedIn = await register({
        email: email.trim(),
        password,
        locale: i18n.resolvedLanguage?.startsWith("en")
          ? UserLocale.English
          : UserLocale.Khmer,
      });
      navigate(signedIn.mustChangePassword ? "/account" : safePath ?? "/", {
        replace: true,
      });
    } catch (error) {
      setRequestError(authErrorKey(error, "register"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      eyebrow={t("register.eyebrow", { brand: branding.siteName })}
      title={t("register.title")}
      description={t("register.description")}
      footer={
        <>
          {t("register.haveAccount")}{" "}
          <Link
            to={loginPath}
            className="sv-auth-link"
          >
            {t("register.loginLink")}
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
          label={t("register.email")}
          placeholder={t("register.emailPlaceholder")}
          value={email}
          onChange={setEmail}
          autoComplete="email"
          error={errors.email ? t(errors.email) : undefined}
        />
        <AuthField
          id="password"
          type="password"
          label={t("register.password")}
          placeholder={t("register.passwordPlaceholder")}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          error={errors.password ? t(errors.password) : undefined}
        />
        <AuthField
          id="confirm-password"
          type="password"
          label={t("register.confirmPassword")}
          placeholder={t("register.confirmPasswordPlaceholder")}
          value={confirmPassword}
          onChange={setConfirmPassword}
          autoComplete="new-password"
          error={errors.confirmPassword ? t(errors.confirmPassword) : undefined}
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
          {t("register.submit")}
        </Button>
      </form>
    </AuthCard>
  );
}
