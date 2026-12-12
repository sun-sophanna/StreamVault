import type { ReactNode } from "react";
import { SYSTEM_ROLE_PERMISSIONS } from "@streamvault/shared";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "./AuthProvider";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const location = useLocation();
  const { t: tCommon } = useTranslation("common");
  const { t: tAdmin } = useTranslation("admin");

  if (status === "loading") {
    return (
      <div className="grid min-h-[65vh] place-items-center text-zinc-400">
        {tCommon("status.loading")}
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  const permissions = user.permissions ?? SYSTEM_ROLE_PERMISSIONS[user.role];
  if (!permissions.some((permission) => permission !== "files.read")) {
    return (
      <main className="mx-auto flex min-h-[65vh] max-w-2xl flex-col items-start justify-center px-6">
        <h1 className="text-4xl font-semibold">
          {tAdmin("accessDeniedTitle")}
        </h1>
        <p className="mt-4 text-zinc-400">{tAdmin("accessDeniedBody")}</p>
        <Link
          to="/"
          className="mt-8 rounded-full bg-[#6d4aff] px-6 py-3 font-semibold text-white"
        >
          {tCommon("actions.backHome")}
        </Link>
      </main>
    );
  }
  return children;
}
