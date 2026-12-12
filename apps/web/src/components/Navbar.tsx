import { useEffect, useState } from "react";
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
import { Sheet, SheetContent, SheetTitle } from "./ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { X } from "lucide-react";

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
  const location = useLocation();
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
    setSearchOpen(false);
  }, [location.pathname]);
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
            <Tooltip>
            <TooltipTrigger render={<button
              type="button"
              className="sv-icon-button"
              onClick={() => setSearchOpen(true)}
              aria-label={t("nav.search")}
            />}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.8" cy="10.8" r="6.6" />
                <path d="m16 16 5 5" />
              </svg>
            </TooltipTrigger>
            <TooltipContent>{t("nav.search")}</TooltipContent>
            </Tooltip>
            <div className="sv-desktop-control">
              <LanguageSwitcher />
            </div>
            <div className="sv-desktop-control">
              <ThemeSwitcher />
            </div>
            {status === "authenticated" ? (
              <DropdownMenu>
                <DropdownMenuTrigger className="sv-avatar" aria-label={t("nav.profile")}>
                  {user?.email.charAt(0).toUpperCase()}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-48">
                  <p className="px-2 py-1.5 text-xs text-muted-foreground">{user?.email}</p>
                  <DropdownMenuItem render={<Link to="/my-list" />}>{t("nav.myList")}</DropdownMenuItem>
                  {canAdmin && <DropdownMenuItem render={<Link to="/admin" />}>{t("nav.admin")}</DropdownMenuItem>}
                  <DropdownMenuItem onClick={() => void logout()}>{t("nav.logout")}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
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
      </header>
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="right" showCloseButton={false} className="w-[min(88vw,360px)] gap-0 overflow-y-auto bg-background p-5">
          <SheetTitle className="mb-5 text-lg">{branding.siteName || t("brand")}</SheetTitle>
          <button type="button" onClick={() => setDrawerOpen(false)} aria-label={t("nav.closeMenu")}
            className="absolute right-4 top-4 rounded-lg p-2 hover:bg-muted/20"><X size={18} /></button>
          <nav aria-label={t("nav.main")} className="flex flex-col gap-1">
            {links.map((link) => renderLink(link, true))}
            {menu.showGenreMegaMenu && <GenresMenu mobile onNavigate={() => setDrawerOpen(false)} />}
            {status === "anonymous" && <Link to="/login" className="sv-nav-link" onClick={() => setDrawerOpen(false)}>{t("nav.login")}</Link>}
            {canAdmin && <Link to="/admin" className="sv-nav-link" onClick={() => setDrawerOpen(false)}>{t("nav.admin")}</Link>}
          </nav>
          <div className="mt-6 flex items-center gap-3"><LanguageSwitcher /><ThemeSwitcher /></div>
        </SheetContent>
      </Sheet>
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
