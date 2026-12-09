import { useState, type FormEvent } from "react";
import { UserLocale, UserRole } from "@streamvault/shared";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "./AuthProvider";
import { AuthCard } from "./AuthCard";
import { AuthField } from "./AuthField";
import { useSiteSettings } from "../settings/SiteConfigProvider";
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
  const { access } = useSiteSettings();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [requestError, setRequestError] = useState<AuthErrorKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === "authenticated" && user) {
    return (
      <Navigate to={user.role === UserRole.Viewer ? "/" : "/admin"} replace />
    );
  }

  if (!access.registrationOpen)
    return (
      <AuthCard
        eyebrow={t("register.eyebrow")}
        title={t("register.closedTitle")}
        description={t("register.closedDescription")}
        footer={
          <Link
            to="/login"
            className="font-semibold text-[var(--sv-accent-ink)]"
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
      navigate(signedIn.role === UserRole.Viewer ? "/" : "/admin", {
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
      eyebrow={t("register.eyebrow")}
      title={t("register.title")}
      description={t("register.description")}
      footer={
        <>
          {t("register.haveAccount")}{" "}
          <Link
            to="/login"
            className="font-semibold text-[#b8acff] hover:text-white"
          >
            {t("register.loginLink")}
          </Link>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="space-y-5"
      >
        <AuthField
          id="email"
          type="email"
          label={t("register.email")}
          value={email}
          onChange={setEmail}
          autoComplete="email"
          error={errors.email ? t(errors.email) : undefined}
        />
        <AuthField
          id="password"
          type="password"
          label={t("register.password")}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          error={errors.password ? t(errors.password) : undefined}
        />
        <AuthField
          id="confirm-password"
          type="password"
          label={t("register.confirmPassword")}
          value={confirmPassword}
          onChange={setConfirmPassword}
          autoComplete="new-password"
          error={errors.confirmPassword ? t(errors.confirmPassword) : undefined}
        />
        {requestError && (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-sm text-rose-200"
          >
            {t(requestError)}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-full bg-[#6d4aff] px-6 py-3.5 font-semibold text-white transition hover:bg-[#8062ff] disabled:cursor-wait disabled:opacity-60"
        >
          {t("register.submit")}
        </button>
      </form>
    </AuthCard>
  );
}
