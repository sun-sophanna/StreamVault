import { useState, type FormEvent } from "react";
import { UserRole } from "@streamvault/shared";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "./AuthProvider";
import { AuthCard } from "./AuthCard";
import { AuthField } from "./AuthField";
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
        to={safePath ?? (user.role === UserRole.Viewer ? "/" : "/admin")}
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
        safePath ?? (signedIn.role === UserRole.Viewer ? "/" : "/admin"),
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
          {t("login.noAccount")}{" "}
          <Link
            to="/register"
            className="font-semibold text-[#b8acff] hover:text-white"
          >
            {t("login.registerLink")}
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
          label={t("login.email")}
          value={email}
          onChange={setEmail}
          autoComplete="email"
          error={errors.email ? t(errors.email) : undefined}
        />
        <AuthField
          id="password"
          type="password"
          label={t("login.password")}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          error={errors.password ? t(errors.password) : undefined}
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
          {t("login.submit")}
        </button>
      </form>
    </AuthCard>
  );
}
