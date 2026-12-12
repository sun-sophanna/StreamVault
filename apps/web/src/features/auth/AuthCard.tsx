import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Film } from "lucide-react";
import { Card } from "../../components/ui/card";
import { useSiteSettings } from "../settings/SiteConfigProvider";
import { useTheme } from "../settings/ThemeProvider";
import { imageUrl } from "../catalog/catalogUtils";

interface AuthCardProps {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer: ReactNode;
}

export function AuthCard({ eyebrow, title, description, children, footer }: AuthCardProps) {
  const { i18n, t } = useTranslation("common");
  const { branding } = useSiteSettings();
  const { resolved } = useTheme();
  const lang = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  const logo = resolved === "light" ? branding.logoLight : branding.logoDark;
  const brand = <Link to="/" className="sv-auth-brand" aria-label={branding.siteName || t("brand")}>
    <span className="sv-brand-icon">{logo ? <img src={imageUrl(logo, "image")} alt="" /> : <Film size={20} aria-hidden="true" />}</span>
    <span>{branding.siteName || t("brand")}</span>
  </Link>;
  return <main className="sv-auth-page">
    <div className="sv-auth-shell">
      <aside className="sv-auth-art">
        {brand}
        <div className="sv-auth-art-copy">
          <span>{eyebrow}</span>
          <h2>{branding.siteName || t("brand")}</h2>
          <p>{branding.tagline[lang] || description}</p>
        </div>
        <div className="sv-auth-art-orbit" aria-hidden="true"><Film size={72} strokeWidth={1} /></div>
      </aside>
      <Card className="sv-auth-card">
        <div className="sv-auth-mobile-brand">{brand}</div>
        <p className="sv-auth-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="sv-auth-description">{description}</p>
        <div className="sv-auth-form">{children}</div>
        <div className="sv-auth-footer">{footer}</div>
      </Card>
    </div>
  </main>;
}
