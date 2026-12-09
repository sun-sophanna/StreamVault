import { useTranslation } from "react-i18next";
import { languageStorageKey, type SupportedLanguage } from "../i18n";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation("common");
  const { languages } = useSiteSettings();
  const active: SupportedLanguage = i18n.resolvedLanguage?.startsWith("en")
    ? "en"
    : "km";

  function choose(language: SupportedLanguage): void {
    try {
      localStorage.setItem(languageStorageKey, language);
    } catch {
      // i18next still switches language for this visit.
    }
    void i18n.changeLanguage(language);
  }

  return (
    <div
      className="flex items-center gap-1 rounded-full border border-white/10 bg-white/5 p-1"
      role="group"
      aria-label={t("language.label")}
    >
      {languages.enabled.includes("km") && (
        <button
          type="button"
          aria-pressed={active === "km"}
          onClick={() => choose("km")}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
            active === "km"
              ? "bg-white text-[#09090d] shadow-sm"
              : "text-zinc-400 hover:text-white"
          }`}
        >
          {t("language.khmer")}
        </button>
      )}
      {languages.enabled.includes("en") && (
        <button
          type="button"
          aria-pressed={active === "en"}
          onClick={() => choose("en")}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
            active === "en"
              ? "bg-white text-[#09090d] shadow-sm"
              : "text-zinc-400 hover:text-white"
          }`}
        >
          {t("language.english")}
        </button>
      )}
    </div>
  );
}
