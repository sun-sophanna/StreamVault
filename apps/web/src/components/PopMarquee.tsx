import { useTranslation } from "react-i18next";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";

export function PopMarquee() {
  const { i18n } = useTranslation();
  const { appearance } = useSiteSettings();
  const language = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  const text = appearance.marqueeText[language].trim();
  if (!appearance.marqueeEnabled || !text) return null;
  return (
    <div className="sv-pop-marquee" aria-label={text}>
      <div className="sv-pop-marquee-track">
        <span>{text}</span><span aria-hidden="true">{text}</span><span aria-hidden="true">{text}</span>
      </div>
    </div>
  );
}
