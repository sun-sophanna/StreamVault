import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";
import { StyleSwitcher } from "./StyleSwitcher";

export function PopFooter() {
  const { t, i18n } = useTranslation("common");
  const { branding, socialFooter, appearance } = useSiteSettings();
  const language = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  return (
    <footer className="sv-pop-footer">
      <div className="sv-pop-footer-inner">
        <div className="sv-pop-footer-brand">
          <Link to="/">{branding.siteName || t("brand")}</Link>
          <p>{socialFooter.footerText[language] || branding.tagline[language] || t("footer")}</p>
          {appearance.allowViewerSwitch && <StyleSwitcher />}
        </div>
        <nav aria-label={t("style.explore")}>
          <h2>{t("style.explore")}</h2>
          <Link to="/movies">{t("nav.movies")}</Link>
          <Link to="/series">{t("nav.series")}</Link>
          <Link to="/feed">{t("nav.feed")}</Link>
          <Link to="/albums">{t("nav.albums")}</Link>
        </nav>
        <nav aria-label={t("style.account")}>
          <h2>{t("style.account")}</h2>
          <Link to="/my-list">{t("nav.myList")}</Link>
          <Link to="/account">{t("nav.profile")}</Link>
          {socialFooter.contactEmail && <a href={`mailto:${socialFooter.contactEmail}`}>{socialFooter.contactEmail}</a>}
        </nav>
        {socialFooter.socialLinks.length > 0 && <nav aria-label={t("style.connect")}>
          <h2>{t("style.connect")}</h2>
          {socialFooter.socialLinks.map((link) => <a key={`${link.platform}:${link.url}`} href={link.url} target="_blank" rel="noreferrer">{link.platform}</a>)}
        </nav>}
      </div>
      <p className="sv-pop-footer-copy">{socialFooter.copyrightText[language]}</p>
    </footer>
  );
}
