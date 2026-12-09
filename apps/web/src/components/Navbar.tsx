import { useState, type FormEvent } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { UserRole } from "@streamvault/shared";
import { useAuth } from "../features/auth/AuthProvider";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";
import { useTheme } from "../features/settings/ThemeProvider";
import { imageUrl } from "../features/catalog/catalogUtils";
import { useCatalogGenres } from "../features/catalog/api/hooks";
import { catalogLanguage } from "../features/catalog/catalogUtils";

const navClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? "text-foreground" : "text-muted transition hover:text-foreground";

export function Navbar() {
  const { t, i18n } = useTranslation("common");
  const { branding, menu } = useSiteSettings();
  const { resolved } = useTheme();
  const language = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  const logoId = resolved === "light" ? branding.logoLight : branding.logoDark;
  const genres = useCatalogGenres(catalogLanguage(language));
  const { user, status, logout } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const canAdmin =
    user?.role === UserRole.Admin || user?.role === UserRole.Editor;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    navigate(
      search.trim()
        ? `/search?q=${encodeURIComponent(search.trim())}`
        : "/search",
    );
    setMenuOpen(false);
  };
  return (
    <header className="sticky top-0 z-50 border-b border-[var(--sv-border)] bg-[var(--sv-bg)]/80 shadow-[0_8px_32px_rgba(0,0,0,.18)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 sm:px-8 lg:px-12">
        <Link to="/" className="group flex shrink-0 items-center gap-2.5">
          {logoId ? (
            <img
              src={imageUrl(logoId, "image")}
              alt=""
              className="size-9 rounded-xl object-contain"
            />
          ) : (
            <span className="grid size-9 place-items-center rounded-xl bg-accent text-[var(--sv-on-accent)] shadow-[0_0_24px_rgba(109,74,255,.4)]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="size-5"
              >
                <path d="m8 5 11 7-11 7V5Z" fill="currentColor" />
              </svg>
            </span>
          )}
          <span className="text-lg font-bold tracking-tight text-foreground">
            {branding.siteName || t("brand")}
          </span>
        </Link>
        <nav
          className="order-3 flex w-full items-center gap-5 overflow-x-auto text-sm font-medium sm:gap-6 lg:order-none lg:w-auto"
          aria-label={t("nav.main")}
        >
          {menu.links
            .filter((link) => link.enabled)
            .map((link) =>
              link.external ? (
                <a
                  key={link.id}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-muted transition hover:text-foreground"
                >
                  {link.label[language]}
                </a>
              ) : (
                <NavLink
                  key={link.id}
                  to={link.href}
                  end={link.href === "/"}
                  className={navClass}
                >
                  {link.label[language]}
                </NavLink>
              ),
            )}
          {menu.showGenreMegaMenu && (
            <details className="group relative">
              <summary className="cursor-pointer text-muted hover:text-foreground">
                {t("site.genres")}
              </summary>
              <div className="absolute left-0 top-8 z-20 grid max-h-80 min-w-48 gap-1 overflow-y-auto rounded-2xl border border-[var(--sv-border)] bg-surface p-3 shadow-xl">
                {genres.data?.map((genre) => (
                  <Link
                    key={genre.id}
                    to={`/search?genre=${encodeURIComponent(genre.slug)}`}
                    className="rounded-lg px-3 py-2 text-sm hover:bg-[var(--sv-surface-raised)]"
                  >
                    {genre.name}
                  </Link>
                ))}
              </div>
            </details>
          )}
          {canAdmin && (
            <NavLink to="/admin" className={navClass}>
              {t("nav.admin")}
            </NavLink>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <form
            onSubmit={submit}
            className="hidden items-center rounded-full border border-white/15 bg-white/5 px-3 py-1.5 focus-within:border-[#6d4aff] sm:flex"
          >
            <button
              type="submit"
              aria-label={t("nav.search")}
              className="text-zinc-400 hover:text-white"
            >
              ⌕
            </button>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={t("nav.search")}
              placeholder={t("nav.search")}
              className="w-24 bg-transparent px-2 text-sm outline-none placeholder:text-zinc-500 lg:w-36"
            />
          </form>
          <Link
            to="/search"
            aria-label={t("nav.search")}
            className="text-xl sm:hidden"
          >
            ⌕
          </Link>
          <LanguageSwitcher />
          <ThemeSwitcher />
          {status === "authenticated" ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label={t("nav.profile")}
                aria-expanded={menuOpen}
                className="grid size-9 place-items-center rounded-full bg-[#6d4aff]/25 font-semibold text-[#d0c5ff] ring-1 ring-[#6d4aff]/45"
              >
                {user?.email.charAt(0).toUpperCase()}
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-11 z-10 min-w-44 rounded-2xl border border-white/15 bg-[#1b1826] p-2 shadow-2xl">
                  <p className="truncate px-3 py-2 text-xs text-zinc-400">
                    {user?.email}
                  </p>
                  {canAdmin && (
                    <Link
                      to="/admin"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-xl px-3 py-2 text-sm hover:bg-white/10"
                    >
                      {t("nav.admin")}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      void logout();
                    }}
                    className="w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-white/10"
                  >
                    {t("nav.logout")}
                  </button>
                </div>
              )}
            </div>
          ) : status === "anonymous" ? (
            <Link
              to="/login"
              className="rounded-full bg-[#6d4aff] px-4 py-2 text-xs font-semibold hover:bg-[#8062ff] sm:text-sm"
            >
              {t("nav.login")}
            </Link>
          ) : null}
        </div>
      </div>
    </header>
  );
}
