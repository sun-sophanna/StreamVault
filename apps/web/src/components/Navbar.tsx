import { Link, NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { UserRole } from "@streamvault/shared";
import { useAuth } from "../features/auth/AuthProvider";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function Navbar() {
  const { t } = useTranslation("common");
  const { user, status, logout } = useAuth();
  const canAdmin =
    user?.role === UserRole.Admin || user?.role === UserRole.Editor;

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#09090d]/80 shadow-[0_8px_32px_rgba(0,0,0,0.12)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8 lg:px-12">
        <div className="flex items-center gap-8">
          <Link to="/" className="group flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-[#6d4aff] text-white shadow-[0_0_24px_rgba(109,74,255,0.4)]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="size-5"
              >
                <path
                  d="m8 5 11 7-11 7V5Z"
                  fill="currentColor"
                  stroke="currentColor"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="text-lg font-bold tracking-tight text-white">
              {t("brand")}
            </span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-zinc-400 md:flex">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                isActive ? "text-white" : "transition hover:text-white"
              }
            >
              {t("nav.home")}
            </NavLink>
            <a href="/#library" className="transition hover:text-white">
              {t("nav.catalog")}
            </a>
            {canAdmin && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  isActive ? "text-white" : "transition hover:text-white"
                }
              >
                {t("nav.admin")}
              </NavLink>
            )}
          </nav>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageSwitcher />
          {status === "authenticated" ? (
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-full border border-white/15 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:border-white/30 hover:bg-white/5 sm:px-5 sm:text-sm"
            >
              {t("nav.logout")}
            </button>
          ) : status === "anonymous" ? (
            <>
              <Link
                to="/login"
                className="hidden rounded-full px-3 py-2 text-sm font-semibold text-zinc-300 transition hover:text-white sm:inline-flex"
              >
                {t("nav.login")}
              </Link>
              <Link
                to="/register"
                className="rounded-full bg-[#6d4aff] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#8062ff] sm:px-5 sm:text-sm"
              >
                {t("nav.register")}
              </Link>
            </>
          ) : null}
        </div>
      </div>
    </header>
  );
}
