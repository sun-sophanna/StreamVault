import { ChevronDown, Globe2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { languageStorageKey, type SupportedLanguage } from "../i18n";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation("common");
  const { languages } = useSiteSettings();
  const active: SupportedLanguage = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";

  function choose(language: string): void {
    if (language !== "km" && language !== "en") return;
    try {
      localStorage.setItem(languageStorageKey, language);
    } catch {
      // i18next still switches language for this visit.
    }
    void i18n.changeLanguage(language);
  }

  return <label className="sv-language-trigger">
    <Globe2 size={17} aria-hidden="true" />
    <span className="sr-only">{t("language.label")}</span>
    <select value={active} onChange={(event) => choose(event.target.value)} aria-label={t("language.label")}>
      {languages.enabled.includes("km") && <option value="km">{t("language.khmer")}</option>}
      {languages.enabled.includes("en") && <option value="en">{t("language.english")}</option>}
    </select>
    <ChevronDown size={14} aria-hidden="true" />
  </label>;
}
