import { useLocation, useOutlet } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Navbar } from "./Navbar";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";
import { useState } from "react";
import { AdminLayout } from "../features/admin/AdminLayout";
import { Toaster } from "./ui/sonner";
import { usePlatform } from "../platform";
import { PublicBottomNavigation } from "../platform/PublicBottomNavigation";
import { useLayoutStyle } from "../features/settings/LayoutStyleProvider";
import { PopMarquee } from "./PopMarquee";
import { PopFooter } from "./PopFooter";

export function AppShell() {
  const platform = usePlatform();
  const { style } = useLayoutStyle();
  const { t } = useTranslation("common");
  const { i18n } = useTranslation();
  const { access, branding, socialFooter } = useSiteSettings();
  const [dismissed, setDismissed] = useState(false);
  const location = useLocation();
  const outlet = useOutlet();
  const reduce = useReducedMotion();
  if (location.pathname.startsWith("/admin"))
    return <AdminLayout>{outlet}</AdminLayout>;
  if (["/login", "/register", "/forgot-password", "/reset-password", "/accept-invite"].includes(location.pathname)) {
    return <div className="min-h-dvh bg-background text-foreground"><Toaster />{outlet}</div>;
  }
  const lang = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  const now = Date.now();
  const announcement = access.announcement;
  const showAnnouncement =
    announcement.enabled &&
    !dismissed &&
    (!announcement.startsAt || Date.parse(announcement.startsAt) <= now) &&
    (!announcement.endsAt || Date.parse(announcement.endsAt) >= now);
  return (
    <div className={`sv-public-shell min-h-screen bg-background text-foreground ${platform.isMiniApp ? "pb-20" : ""}`}>
      {style === "pop" && <PopMarquee />}
      {!platform.isMiniApp && <Navbar />}
      <PublicBottomNavigation />
      <Toaster />
      {!platform.isMiniApp && showAnnouncement && (
        <aside className="flex items-center justify-center gap-4 bg-accent px-5 py-2 text-center text-sm font-semibold text-[var(--sv-on-accent)]">
          <span>{announcement.text[lang]}</span>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label={t("site.announcementClose")}
          >
            ×
          </button>
        </aside>
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={location.pathname}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.22 }}
        >
          {outlet}
        </motion.div>
      </AnimatePresence>
      {!platform.isMiniApp && (style === "pop" ? <PopFooter /> : <footer className="border-t border-[var(--sv-border)] px-5 py-8 text-center text-sm text-muted">
        <p>
          {socialFooter.footerText[lang] ||
            branding.tagline[lang] ||
            t("footer")}
        </p>
        {socialFooter.socialLinks.length > 0 && (
          <div className="mt-3 flex justify-center gap-4">
            {socialFooter.socialLinks.map((link) => (
              <a
                key={`${link.platform}:${link.url}`}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="text-[var(--sv-accent-ink)] hover:underline"
              >
                {link.platform}
              </a>
            ))}
          </div>
        )}
        {socialFooter.contactEmail && (
          <a
            href={`mailto:${socialFooter.contactEmail}`}
            className="mt-3 block hover:underline"
          >
            {socialFooter.contactEmail}
          </a>
        )}
        <p className="mt-3">{socialFooter.copyrightText[lang]}</p>
      </footer>)}
    </div>
  );
}
