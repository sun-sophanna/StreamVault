import { useEffect } from "react";
import { Home, Search, Bookmark, UserRound, Clapperboard, Images } from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { usePlatform } from ".";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";

export function PublicBottomNavigation() {
  const platform = usePlatform();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation("common");
  const { feed, albums } = useSiteSettings();
  useEffect(() => {
    if (!platform.isMiniApp || location.pathname === "/") { platform.backButton.hide(); return; }
    const off = platform.backButton.show(() => { if (Number(window.history.state?.idx) > 0) void navigate(-1); else void navigate("/"); });
    return () => { off(); platform.backButton.hide(); };
  }, [platform, location.pathname, navigate]);
  useEffect(() => {
    if (!platform.isMiniApp || !platform.startParam) return;
    const match = /^(title|genre)_([a-z0-9][a-z0-9-]{0,100})$/i.exec(platform.startParam);
    if (match) void navigate(`/${match[1]}/${encodeURIComponent(match[2]!)}`, { replace: true });
  }, [platform, navigate]);
  const tabs = [
    { to: "/", label: t("nav.home"), icon: Home },
    ...(feed.enabled && feed.showInMenu ? [{ to: "/feed", label: t("nav.feed"), icon: Clapperboard }] : []),
    ...(albums.enabled && albums.showInMenu ? [{ to: "/albums", label: t("nav.albums"), icon: Images }] : []),
    { to: "/search", label: t("nav.search"), icon: Search },
    ...(!albums.enabled ? [{ to: "/my-list", label: t("nav.myList"), icon: Bookmark }] : []),
    { to: "/account", label: t("nav.profile"), icon: UserRound },
  ];
  return <nav aria-label={t("nav.main")} className="sv-bottom-nav" style={{ gridTemplateColumns: `repeat(${tabs.length},minmax(0,1fr))` }}>
    {tabs.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === "/"} onClick={() => platform.haptic("selection")} className={({ isActive }) => {
      const browsing = to === "/search" && /^\/(movies|series|new|genre)(\/|$)/.test(location.pathname);
      const albumPage = to === "/albums" && /^\/(album|model|models|category)(\/|$)/.test(location.pathname);
      return `sv-bottom-tab ${isActive || browsing || albumPage ? "sv-bottom-tab-active" : ""}`;
    }}>
      <Icon className="size-5 shrink-0" aria-hidden="true" /><span className="max-w-full truncate">{label}</span>
    </NavLink>)}
  </nav>;
}

export function miniAppLink(kind: "title" | "genre", slug: string): string {
  const username = import.meta.env.VITE_TELEGRAM_BOT_USERNAME?.replace(/^@/, "");
  const shortName = import.meta.env.VITE_TELEGRAM_MINI_APP_SHORT_NAME;
  if (!username) return new URL(`/${kind}/${encodeURIComponent(slug)}`, window.location.origin).toString();
  const path = shortName ? `/${encodeURIComponent(shortName)}` : "";
  return `https://t.me/${encodeURIComponent(username)}${path}?startapp=${kind}_${encodeURIComponent(slug)}`;
}
