import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { NavLink, Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { UserRole } from "@streamvault/shared";
import { useAuth } from "../features/auth/AuthProvider";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";
import { useTheme } from "../features/settings/ThemeProvider";
import { imageUrl } from "../features/catalog/catalogUtils";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { GenresMenu } from "./GenresMenu";
import { SearchOverlay } from "./SearchOverlay";

export function Navbar() {
  const { t, i18n } = useTranslation("common");
  const { branding, menu } = useSiteSettings();
  const { resolved } = useTheme();
  const { user, status, logout } = useAuth();
  const lang = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  const logo = resolved === "light" ? branding.logoLight : branding.logoDark;
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profile = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const reduce = useReducedMotion();
  const canAdmin =
    user?.role === UserRole.Admin || user?.role === UserRole.Editor;
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 16);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  useEffect(() => {
    setDrawerOpen(false);
    setProfileOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);
  useEffect(() => {
    if (!profileOpen && !drawerOpen) return;
    const outside = (event: PointerEvent) => {
      if (profileOpen && !profile.current?.contains(event.target as Node))
        setProfileOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProfileOpen(false);
        setDrawerOpen(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [profileOpen, drawerOpen]);
  const links = menu.links.filter((link) => link.enabled);
  const renderLink = (link: (typeof links)[number], mobile: boolean) =>
    link.external ? (
      <a
        key={link.id}
        href={link.href}
        target="_blank"
        rel="noreferrer"
        className="sv-nav-link"
        onClick={() => mobile && setDrawerOpen(false)}
      >
        {link.label[lang]}
      </a>
    ) : (
      <NavLink
        key={link.id}
        to={link.href}
        end={link.href === "/"}
        className={({ isActive }) =>
          `sv-nav-link ${isActive ? "sv-nav-active" : ""}`
        }
        onClick={() => mobile && setDrawerOpen(false)}
      >
        {link.label[lang]}
      </NavLink>
    );
  return (
    <>
      <header className={`sv-navbar ${scrolled ? "sv-navbar-scrolled" : ""}`}>
        <div className="sv-navbar-inner">
          <Link
            to="/"
            className="sv-brand"
            aria-label={branding.siteName || t("brand")}
          >
            {logo ? (
              <img src={imageUrl(logo, "image")} alt="" />
            ) : (
              <span className="sv-brand-mark" aria-hidden="true">
                ▶
              </span>
            )}
            <span>{branding.siteName || t("brand")}</span>
          </Link>
          <nav className="sv-desktop-nav" aria-label={t("nav.main")}>
            {links.map((link) => renderLink(link, false))}
            {menu.showGenreMegaMenu && <GenresMenu />}
          </nav>
          <div className="sv-nav-actions">
            <button
              type="button"
              className="sv-icon-button"
              onClick={() => setSearchOpen(true)}
              aria-label={t("nav.search")}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.8" cy="10.8" r="6.6" />
                <path d="m16 16 5 5" />
              </svg>
            </button>
            <div className="sv-desktop-control">
              <LanguageSwitcher />
            </div>
            <div className="sv-desktop-control">
              <ThemeSwitcher />
            </div>
            {status === "authenticated" ? (
              <div ref={profile} className="sv-profile-anchor">
                <button
                  type="button"
                  className="sv-avatar"
                  onClick={() => setProfileOpen((value) => !value)}
                  aria-label={t("nav.profile")}
                  aria-expanded={profileOpen}
                >
                  {user?.email.charAt(0).toUpperCase()}
                </button>
                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      className="sv-profile-menu"
                      initial={reduce ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? undefined : { opacity: 0, y: 6 }}
                    >
                      <p>{user?.email}</p>
                      <Link to="/my-list" onClick={() => setProfileOpen(false)}>
                        {t("nav.myList")}
                      </Link>
                      {canAdmin && (
                        <Link to="/admin" onClick={() => setProfileOpen(false)}>
                          {t("nav.admin")}
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          void logout();
                        }}
                      >
                        {t("nav.logout")}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : status === "anonymous" ? (
              <Link
                to="/login"
                className="sv-pill sv-pill-accent sv-login-link"
              >
                {t("nav.login")}
              </Link>
            ) : null}
            <button
              type="button"
              className="sv-icon-button sv-mobile-trigger"
              onClick={() => setDrawerOpen((value) => !value)}
              aria-label={drawerOpen ? t("nav.closeMenu") : t("nav.openMenu")}
              aria-expanded={drawerOpen}
              aria-controls="sv-mobile-drawer"
            >
              {drawerOpen ? "×" : "☰"}
            </button>
          </div>
        </div>
        <AnimatePresence>
          {drawerOpen && (
            <motion.nav
              id="sv-mobile-drawer"
              className="sv-mobile-drawer"
              aria-label={t("nav.main")}
              initial={reduce ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={reduce ? undefined : { height: 0, opacity: 0 }}
            >
              {links.map((link) => renderLink(link, true))}
              {menu.showGenreMegaMenu && (
                <GenresMenu mobile onNavigate={() => setDrawerOpen(false)} />
              )}
              {status === "anonymous" && (
                <Link
                  to="/login"
                  className="sv-nav-link"
                  onClick={() => setDrawerOpen(false)}
                >
                  {t("nav.login")}
                </Link>
              )}
              {canAdmin && (
                <Link
                  to="/admin"
                  className="sv-nav-link"
                  onClick={() => setDrawerOpen(false)}
                >
                  {t("nav.admin")}
                </Link>
              )}
              <div className="sv-mobile-controls">
                <LanguageSwitcher />
                <ThemeSwitcher />
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
