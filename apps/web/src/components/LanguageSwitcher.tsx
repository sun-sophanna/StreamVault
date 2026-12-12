import { ChevronDown, Globe2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { languageStorageKey, type SupportedLanguage } from "../i18n";
import { useSiteSettings } from "../features/settings/SiteConfigProvider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation("common");
  const { languages } = useSiteSettings();
  const active: SupportedLanguage = i18n.resolvedLanguage?.startsWith("en") ? "en" : "km";
  const enabled = languages.enabled.filter((language): language is SupportedLanguage =>
    language === "km" || language === "en");

  function choose(language: string): void {
    if (language !== "km" && language !== "en") return;
    try {
      localStorage.setItem(languageStorageKey, language);
    } catch {
      // i18next still switches language for this visit.
    }
    void i18n.changeLanguage(language);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="sv-language-trigger" aria-label={t("language.label")}>
        <Globe2 size={17} aria-hidden="true" />
        <span>{active === "km" ? "ខ្មែរ" : "EN"}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="sv-public-menu sv-language-menu">
        <DropdownMenuLabel>{t("language.label")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={active} onValueChange={choose}>
          {enabled.map((language) => (
            <DropdownMenuRadioItem key={language} value={language}>
              <span className="sv-language-code">{language === "km" ? "ខ" : "EN"}</span>
              <span>{t(language === "km" ? "language.khmer" : "language.english")}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
