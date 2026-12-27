import { useEffect } from "react";
import { Home, Search, Bookmark, UserRound, Clapperboard } from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { usePlatform } from ".";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";

export function MiniAppNavigation() {
  const platform = usePlatform();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation("common");
  const feed = useSiteSettings().feed;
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
    { to: "/search", label: t("nav.search"), icon: Search },
    { to: "/my-list", label: t("nav.myList"), icon: Bookmark },
    { to: "/account", label: t("nav.profile"), icon: UserRound },
  ];
  return <nav aria-label={t("nav.main")} className={`fixed inset-x-0 bottom-0 z-50 grid ${feed.enabled && feed.showInMenu ? "grid-cols-5" : "grid-cols-4"} border-t border-border bg-card/95 pl-[max(0.5rem,var(--tg-viewport-safe-area-inset-left,var(--tg-safe-left,0px)))] pr-[max(0.5rem,var(--tg-viewport-safe-area-inset-right,var(--tg-safe-right,0px)))] pb-[max(0.25rem,var(--tg-viewport-safe-area-inset-bottom,var(--tg-safe-bottom,0px)))] backdrop-blur-lg`}>
    {tabs.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === "/"} onClick={() => platform.haptic()} className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] leading-[1.6] ${isActive ? "text-primary" : "text-muted-foreground"}`}>
      <Icon className="size-5" aria-hidden="true" /><span>{label}</span>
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
