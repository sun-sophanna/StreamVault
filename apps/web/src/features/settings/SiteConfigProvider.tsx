import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import {
  defaultSiteSettings,
  UserRole,
  type SiteConfig,
} from "@streamvault/shared";
import { useAuth } from "../auth/AuthProvider";
import { imageUrl } from "../catalog/catalogUtils";
import { useSiteConfig } from "./api/hooks";
import { ThemeProvider } from "./ThemeProvider";
import { LayoutStyleProvider } from "./LayoutStyleProvider";
import { StartupScreen } from "./StartupScreen";
import { languageStorageKey } from "../../i18n";

const fallback: SiteConfig = { version: 1, groups: defaultSiteSettings };
const SiteConfigContext = createContext<SiteConfig>(fallback);
const meta = (name: string, content: string, property = false) => {
  const attribute = property ? "property" : "name";
  let element = document.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${name}"]`,
  );
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, name);
    document.head.append(element);
  }
  element.content = content;
};

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const query = useSiteConfig();
  const config = query.data ?? fallback;
  const { i18n, t } = useTranslation("common");
  const location = useLocation();
  const { user, status, serverUnavailable, retrySession } = useAuth();
  const language = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  const { branding, seo, languages, access } = config.groups;
  useEffect(() => {
    const stored = (() => {
      try {
        return localStorage.getItem(languageStorageKey);
      } catch {
        return null;
      }
    })();
    if (!stored || !languages.enabled.includes(language))
      void i18n.changeLanguage(languages.defaultLanguage);
  }, [languages, i18n, language]);
  useEffect(() => {
    document.title = seo.titleTemplate[language].replace(
      "%s",
      branding.siteName,
    );
    meta("description", seo.description[language]);
    meta("keywords", seo.keywords[language].join(", "));
    meta("og:title", document.title, true);
    meta("og:description", seo.description[language], true);
    if (branding.ogImage)
      meta(
        "og:image",
        new URL(
          imageUrl(branding.ogImage, "image"),
          window.location.origin,
        ).toString(),
        true,
      );
    else document.head.querySelector('meta[property="og:image"]')?.remove();
    if (branding.favicon) {
      let icon =
        document.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!icon) {
        icon = document.createElement("link");
        icon.rel = "icon";
        document.head.append(icon);
      }
      icon.href = imageUrl(branding.favicon, "image");
    } else document.head.querySelector('link[rel="icon"]')?.remove();
  }, [branding, seo, language, location]);
  const admin = user?.role === UserRole.Admin || user?.role === UserRole.Editor;
  const maintenance =
    access.maintenanceMode &&
    !admin &&
    !location.pathname.startsWith("/admin") &&
    location.pathname !== "/login";
  return (
    <SiteConfigContext.Provider value={config}>
      <ThemeProvider theme={config.groups.theme}>
        <LayoutStyleProvider appearance={config.groups.appearance}>
        {!query.data && (query.isPending || query.isError) ? (
          <StartupScreen brandName={branding.siteName} offline={query.isError} onRetry={() => void query.refetch()} />
        ) : status === "loading" ? (
          <StartupScreen brandName={branding.siteName} offline={serverUnavailable} onRetry={serverUnavailable ? retrySession : undefined} />
        ) : maintenance ? (
          <main className="grid min-h-screen place-items-center bg-background px-6 text-center text-foreground">
            <div>
              <h1 className="text-3xl font-semibold">{branding.siteName}</h1>
              <p className="mt-5 text-muted">
                {access.maintenanceMessage[language] || t("site.maintenance")}
              </p>
            </div>
          </main>
        ) : (
          children
        )}
        </LayoutStyleProvider>
      </ThemeProvider>
    </SiteConfigContext.Provider>
  );
}

export const useSiteSettings = () => useContext(SiteConfigContext).groups;
