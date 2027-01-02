import "i18next";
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

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    strictKeyChecks: true;
    resources: {
      common: typeof enCommon;
      auth: typeof enAuth;
      catalog: typeof enCatalog;
      player: typeof enPlayer;
      admin: typeof enAdmin;
      account: typeof enAccount;
      telegramBrowser: typeof enTelegramBrowser;
      feed: typeof enFeed;
      albums: typeof enAlbums;
      personal: typeof enPersonal;
    };
  }
}
