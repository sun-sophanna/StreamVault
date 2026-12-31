import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Film, LayoutGrid, Search, Shuffle, UserRound, X } from "lucide-react";
import { SYSTEM_ROLE_PERMISSIONS } from "@streamvault/shared";
import { useAuth } from "../features/auth/AuthProvider";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";
import { useTheme } from "../features/settings/ThemeProvider";
import { useLayoutStyle } from "../features/settings/LayoutStyleProvider";
import { useCatalogHome } from "../features/catalog/api/hooks";
import { catalogLanguage, imageUrl } from "../features/catalog/catalogUtils";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { GenresMenu } from "./GenresMenu";
import { SearchOverlay } from "./SearchOverlay";
import { Sheet, SheetContent, SheetTitle } from "./ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";

export function Navbar() {
  const { t, i18n } = useTranslation("common");
  const { branding, feed, albums, appearance } = useSiteSettings();
  const { style, setStyle } = useLayoutStyle();
  const { resolved } = useTheme();
  const { user, status, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const lang = catalogLanguage(i18n.language);
  const home = useCatalogHome(lang, user?.id ?? null);
  const logo = resolved === "light" ? branding.logoLight : branding.logoDark;
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const granted = user ? user.permissions ?? SYSTEM_ROLE_PERMISSIONS[user.role] : [];
  const canAdmin = granted.some((permission) => permission !== "files.read");
  useEffect(() => { setDrawerOpen(false); setSearchOpen(false); }, [location.pathname]);
  useEffect(() => {
    const openSearch = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", openSearch);
    return () => window.removeEventListener("keydown", openSearch);
  }, []);
  const links = [
    { to: "/", label: t("nav.home"), end: true },
    { to: "/movies", label: t("nav.movies") },
    { to: "/series", label: t("nav.series") },
    { to: "/new", label: t("nav.new") },
    ...(feed.enabled && feed.showInMenu ? [{ to: "/feed", label: t("nav.feed") }] : []),
    ...(albums.enabled && albums.showInMenu ? [{ to: "/albums", label: t("nav.albums") }] : []),
    ...(style === "pop" && albums.enabled ? [{ to: "/models", label: t("style.models") }] : []),
  ];
  const desktopLinks = style === "pop"
    ? links.filter((link) => ["/movies", "/series", "/albums", "/models"].includes(link.to))
    : links;
  const browseLinks = links.filter((link) => ["/movies", "/series", "/new"].includes(link.to));
  const randomTitle = () => {
    const candidates = [...(home.data?.trending ?? []), ...(home.data?.new ?? [])];
    if (!candidates.length) { navigate("/movies?sort=popular"); return; }
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    if (chosen) navigate(`/title/${encodeURIComponent(chosen.slug)}`);
  };
  return <>
    <header className="sv-navbar" data-overlay-open={drawerOpen || searchOpen}>
      <div className="sv-navbar-inner">
        <Link to="/" className="sv-brand" aria-label={branding.siteName || t("brand")}>
          <span className="sv-brand-icon">{logo ? <img src={imageUrl(logo, "image")} alt="" /> : <Film size={19} aria-hidden="true" />}</span>
          <span className="truncate">{branding.siteName || t("brand")}</span>
        </Link>
        <nav className="sv-desktop-nav" aria-label={t("nav.main")}>
          {desktopLinks.map((link) => <NavLink key={link.to} to={link.to} end={link.end}
            className={({ isActive }) => `sv-nav-link ${isActive ? "sv-nav-active" : ""}`}>{link.label}</NavLink>)}
          <GenresMenu />
        </nav>
        <div className="sv-nav-actions">
          <div className="sv-nav-search">
            <Search size={17} aria-hidden="true" />
            <input type="search" readOnly placeholder={t("nav.search")} aria-label={t("nav.search")}
              onFocus={() => setSearchOpen(true)} onClick={() => setSearchOpen(true)} />
          </div>
          <button type="button" className="sv-nav-square sv-desktop-control" onClick={randomTitle} aria-label={t("nav.random")} title={t("nav.random")}><Shuffle size={18} /></button>
          <Link to="/my-list" className="sv-nav-list sv-desktop-control">{t("nav.myList")}</Link>
          <div className="sv-desktop-control"><LanguageSwitcher /></div>
          <div className="sv-desktop-control"><ThemeSwitcher /></div>
          {status === "authenticated" ? <DropdownMenu>
            <DropdownMenuTrigger className="sv-avatar" aria-label={t("nav.profile")}><UserRound size={17} /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="sv-public-menu min-w-48">
              <p className="px-2 py-1.5 text-xs text-muted-foreground">{user?.email}</p>
              <DropdownMenuItem render={<Link to="/account" />}>{t("nav.profile")}</DropdownMenuItem>
              <DropdownMenuItem render={<Link to="/my-list" />}>{t("nav.myList")}</DropdownMenuItem>
              {canAdmin && <DropdownMenuItem render={<Link to="/admin" />}>{t("nav.admin")}</DropdownMenuItem>}
              {appearance.allowViewerSwitch && <>
                <DropdownMenuItem onClick={() => setStyle("classic")}>{t("style.classic")}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setStyle("pop")}>{t("style.pop")}</DropdownMenuItem>
              </>}
              <DropdownMenuItem onClick={() => void logout()}>{t("nav.logout")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu> : status === "anonymous" ? <Link to="/login" className="sv-nav-login">{t("nav.login")}</Link> : null}
          <button type="button" className="sv-nav-square sv-mobile-trigger" onClick={() => setDrawerOpen(true)}
            aria-label={t("nav.browse")}><LayoutGrid size={18} /><span>{t("nav.browse")}</span></button>
        </div>
      </div>
    </header>
    <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
      <SheetContent side="right" showCloseButton={false} className="sv-public-drawer w-[min(88vw,360px)] gap-0 overflow-y-auto p-5">
        <SheetTitle className="mb-5 text-lg">{branding.siteName || t("brand")}</SheetTitle>
        <button type="button" onClick={() => setDrawerOpen(false)} aria-label={t("nav.closeMenu")}
          className="absolute right-4 top-4 rounded-lg p-2 hover:bg-muted/20"><X size={18} /></button>
        <nav aria-label={t("nav.main")} className="flex flex-col gap-1">
          {browseLinks.map((link) => <NavLink key={link.to} to={link.to} end={link.end} onClick={() => setDrawerOpen(false)} className={({ isActive }) =>
            `sv-nav-link ${isActive ? "sv-nav-active" : ""}`}>{link.label}</NavLink>)}
          {albums.enabled && albums.showInMenu && <Link to="/albums" className="sv-nav-link" onClick={() => setDrawerOpen(false)}>{t("nav.albums")}</Link>}
          {style === "pop" && albums.enabled && <Link to="/models" className="sv-nav-link" onClick={() => setDrawerOpen(false)}>{t("style.models")}</Link>}
          <Link to="/my-list" className="sv-nav-link" onClick={() => setDrawerOpen(false)}>{t("nav.myList")}</Link>
          <GenresMenu mobile onNavigate={() => setDrawerOpen(false)} />
          <button type="button" className="sv-nav-link text-left" onClick={() => { setDrawerOpen(false); randomTitle(); }}>{t("nav.random")}</button>
          {status === "anonymous" && <Link to="/login" className="sv-nav-link">{t("nav.login")}</Link>}
          {status === "authenticated" && <button type="button" className="sv-nav-link text-left" onClick={() => void logout()}>{t("nav.logout")}</button>}
          {status === "authenticated" && <Link to="/account" className="sv-nav-link">{t("nav.profile")}</Link>}
          {canAdmin && <Link to="/admin" className="sv-nav-link">{t("nav.admin")}</Link>}
        </nav>
        <div className="mt-6 flex items-center gap-3"><LanguageSwitcher /><ThemeSwitcher /></div>
      </SheetContent>
    </Sheet>
    <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
  </>;
}
