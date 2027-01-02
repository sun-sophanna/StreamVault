import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import enAdmin from "./locales/en/admin.json";
import enAccount from "./locales/en/account.json";
import enAuth from "./locales/en/auth.json";
import enCatalog from "./locales/en/catalog.json";
import enCommon from "./locales/en/common.json";
import enPlayer from "./locales/en/player.json";
import enTelegramBrowser from "./locales/en/telegramBrowser.json";
import enFeed from "./locales/en/feed.json";
import enAlbums from "./locales/en/albums.json";
import enPersonal from "./locales/en/personal.json";
import kmAdmin from "./locales/km/admin.json";
import kmAccount from "./locales/km/account.json";
import kmAuth from "./locales/km/auth.json";
import kmCatalog from "./locales/km/catalog.json";
import kmCommon from "./locales/km/common.json";
import kmPlayer from "./locales/km/player.json";
import kmTelegramBrowser from "./locales/km/telegramBrowser.json";
import kmFeed from "./locales/km/feed.json";
import kmAlbums from "./locales/km/albums.json";
import kmPersonal from "./locales/km/personal.json";

export const languageStorageKey = "streamvault.language";
export type SupportedLanguage = "km" | "en";

const enResources = {
  common: enCommon,
  auth: enAuth,
  catalog: enCatalog,
  player: enPlayer,
  admin: enAdmin,
  account: enAccount,
  telegramBrowser: enTelegramBrowser,
  feed: enFeed,
  albums: enAlbums,
  personal: enPersonal,
};

const kmResources: typeof enResources = {
  common: kmCommon,
  auth: kmAuth,
  catalog: kmCatalog,
  player: kmPlayer,
  admin: kmAdmin,
  account: kmAccount,
  telegramBrowser: kmTelegramBrowser,
  feed: kmFeed,
  albums: kmAlbums,
  personal: kmPersonal,
};

function setDocumentLanguage(language: string): void {
  document.documentElement.lang = language.startsWith("en") ? "en" : "km";
  document.title = i18n.t("brand", { ns: "common" });
}

i18n.on("languageChanged", setDocumentLanguage);

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en: enResources, km: kmResources },
    defaultNS: "common",
    ns: [
      "common",
      "auth",
      "catalog",
      "player",
      "admin",
      "account",
      "telegramBrowser",
      "feed",
      "albums",
      "personal",
    ],
    supportedLngs: ["km", "en"],
    load: "languageOnly",
    fallbackLng: "km",
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: languageStorageKey,
      caches: [],
    },
    interpolation: { escapeValue: false },
  })
  .then(() => setDocumentLanguage(i18n.resolvedLanguage ?? "km"));

export default i18n;
