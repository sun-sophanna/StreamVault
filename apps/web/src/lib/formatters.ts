import type { SupportedLanguage } from "../i18n";

function intlLocale(language: SupportedLanguage): string {
  return language === "km" ? "km-KH" : "en-US";
}

export function formatNumber(
  value: number,
  language: SupportedLanguage,
): string {
  return new Intl.NumberFormat(intlLocale(language)).format(value);
}

export function formatDate(value: Date, language: SupportedLanguage): string {
  return new Intl.DateTimeFormat(intlLocale(language), {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(value);
}
