export type SiteLanguage = "km" | "en";
export type LocalizedText = Record<SiteLanguage, string>;
export type SiteThemeMode = "dark" | "light" | "system";
export type SiteCornerRadius = "small" | "medium" | "large";
export type SiteFont = "inter" | "noto-sans-khmer";
export type LayoutStyle = "classic" | "pop";
export type HomeSectionType =
  "hero" | "genre" | "collection" | "trending" | "new" | "continue";

export interface SiteSettingsGroups {
  branding: {
    siteName: string;
    tagline: LocalizedText;
    logoLight: string | null;
    logoDark: string | null;
    favicon: string | null;
    ogImage: string | null;
  };
  theme: {
    accentColor: string;
    defaultTheme: SiteThemeMode;
    cornerRadius: SiteCornerRadius;
    fontChoice: SiteFont;
  };
  appearance: {
    layoutStyle: LayoutStyle;
    allowViewerSwitch: boolean;
    miniAppStyle: "inherit" | LayoutStyle;
    marqueeEnabled: boolean;
    marqueeText: LocalizedText;
    heroHeadline: LocalizedText;
    palette: { pink: string; cyan: string; yellow: string; lime: string; lilac: string };
  };
  home: {
    sections: Array<{
      id: string;
      type: HomeSectionType;
      enabled: boolean;
      title: LocalizedText;
      genreSlug: string | null;
      collectionSlug: string | null;
      mediaIds?: string[];
    }>;
  };
  menu: {
    showGenreMegaMenu: boolean;
    links: Array<{
      id: string;
      label: LocalizedText;
      href: string;
      external: boolean;
      enabled: boolean;
    }>;
  };
  seo: {
    titleTemplate: LocalizedText;
    description: LocalizedText;
    keywords: Record<SiteLanguage, string[]>;
  };
  socialFooter: {
    socialLinks: Array<{ platform: string; url: string }>;
    footerText: LocalizedText;
    contactEmail: string | null;
    copyrightText: LocalizedText;
  };
  languages: { enabled: SiteLanguage[]; defaultLanguage: SiteLanguage };
  access: {
    maintenanceMode: boolean;
    maintenanceMessage: LocalizedText;
    registrationOpen: boolean;
    announcement: {
      enabled: boolean;
      text: LocalizedText;
      startsAt: string | null;
      endsAt: string | null;
    };
  };
  player: {
    defaultQuality: "auto" | "480p" | "720p" | "1080p";
    autoplayNext: boolean;
    watermarkText: string;
  };
  feed: {
    enabled: boolean;
    title: LocalizedText;
    showInMenu: boolean;
    pinnedMediaIds: string[];
  };
  albums: {
    enabled: boolean;
    showInMenu: boolean;
    requireAgeGate: boolean;
    defaultView?: "grid" | "stack";
  };
  telegramSync: {
    enabled: boolean;
    sendAs: "document" | "media";
    captionLanguages: "both" | "en" | "km";
    syncMature: boolean;
    onDelete: "nothing"; // Legacy persisted value; explicit admin removals now delete album-owned Telegram media/topics.
  };
}

export type SiteSettingsGroup = keyof SiteSettingsGroups;
export interface SiteConfig {
  version: number;
  groups: SiteSettingsGroups;
}

export const defaultSiteSettings: SiteSettingsGroups = {
  branding: {
    siteName: "StreamVault",
    tagline: { km: "", en: "A new home for your media." },
    logoLight: null,
    logoDark: null,
    favicon: null,
    ogImage: null,
  },
  theme: {
    accentColor: "#6d4aff",
    defaultTheme: "dark",
    cornerRadius: "large",
    fontChoice: "inter",
  },
  appearance: {
    layoutStyle: "classic",
    allowViewerSwitch: true,
    miniAppStyle: "inherit",
    marqueeEnabled: true,
    marqueeText: { km: "ថ្មីក្នុងសប្ដាហ៍នេះ ✶ ភាពយន្ត ✶ រឿងភាគ ✶ អាល់ប៊ុម", en: "NEW THIS WEEK ✶ MOVIES ✶ SERIES ✶ ALBUMS" },
    heroHeadline: { km: "មើលរឿងថ្មីៗ", en: "WATCH WHAT’S NEW" },
    palette: { pink: "#ff6b9d", cyan: "#5ce1e6", yellow: "#ffd23f", lime: "#b8f35d", lilac: "#c9a7ff" },
  },
  home: {
    sections: [
      {
        id: "hero",
        type: "hero",
        enabled: true,
        title: { km: "", en: "Featured" },
        genreSlug: null,
        collectionSlug: null,
      },
      {
        id: "continue",
        type: "continue",
        enabled: true,
        title: { km: "បន្តមើល", en: "Continue Watching" },
        genreSlug: null,
        collectionSlug: null,
      },
      {
        id: "trending",
        type: "trending",
        enabled: true,
        title: { km: "កំពុងពេញនិយម", en: "Trending Now" },
        genreSlug: null,
        collectionSlug: null,
      },
      {
        id: "new",
        type: "new",
        enabled: true,
        title: { km: "ថ្មី", en: "New" },
        genreSlug: null,
        collectionSlug: null,
      },
      {
        id: "genre",
        type: "genre",
        enabled: true,
        title: { km: "", en: "Genres" },
        genreSlug: null,
        collectionSlug: null,
      },
    ],
  },
  menu: {
    showGenreMegaMenu: false,
    links: [
      {
        id: "home",
        label: { km: "ទំព័រដើម", en: "Home" },
        href: "/",
        external: false,
        enabled: true,
      },
      {
        id: "movies",
        label: { km: "ភាពយន្ត", en: "Movies" },
        href: "/movies",
        external: false,
        enabled: true,
      },
      {
        id: "series",
        label: { km: "រឿងភាគ", en: "Series" },
        href: "/series",
        external: false,
        enabled: true,
      },
      {
        id: "my-list",
        label: { km: "បញ្ជីរបស់ខ្ញុំ", en: "My List" },
        href: "/my-list",
        external: false,
        enabled: true,
      },
    ],
  },
  seo: {
    titleTemplate: { km: "%s", en: "%s" },
    description: { km: "", en: "A new home for your media." },
    keywords: { km: [], en: [] },
  },
  socialFooter: {
    socialLinks: [],
    footerText: { km: "", en: "A new home for your media." },
    contactEmail: null,
    copyrightText: { km: "", en: "© StreamVault" },
  },
  languages: { enabled: ["km", "en"], defaultLanguage: "km" },
  access: {
    maintenanceMode: false,
    maintenanceMessage: {
      km: "កំពុងថែទាំគេហទំព័រ",
      en: "The site is under maintenance.",
    },
    registrationOpen: true,
    announcement: {
      enabled: false,
      text: { km: "", en: "" },
      startsAt: null,
      endsAt: null,
    },
  },
  player: { defaultQuality: "auto", autoplayNext: true, watermarkText: "" },
  feed: { enabled: true, title: { km: "ថ្មីៗបំផុត", en: "Latest" }, showInMenu: true, pinnedMediaIds: [] },
  albums: { enabled: false, showInMenu: true, requireAgeGate: true, defaultView: "grid" },
  telegramSync: { enabled: false, sendAs: "document", captionLanguages: "both", syncMature: false, onDelete: "nothing" },
};
