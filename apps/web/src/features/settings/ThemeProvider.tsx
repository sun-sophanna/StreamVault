import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SiteSettingsGroups, SiteThemeMode } from "@streamvault/shared";
import { usePlatform } from "../../platform";

const storageKey = "streamvault.theme";
type ThemeContextValue = {
  mode: SiteThemeMode;
  resolved: "dark" | "light";
  setMode: (mode: SiteThemeMode) => void;
};
const ThemeContext = createContext<ThemeContextValue | null>(null);

function savedMode(): SiteThemeMode | null {
  try {
    const value = localStorage.getItem(storageKey);
    return value === "dark" || value === "light" || value === "system"
      ? value
      : null;
  } catch {
    return null;
  }
}

export function applyTheme(
  mode: SiteThemeMode,
  theme: SiteSettingsGroups["theme"],
): "dark" | "light" {
  const resolved =
    mode === "system"
      ? window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark"
      : mode;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.setProperty("--sv-accent", theme.accentColor);
  const hex = theme.accentColor.slice(1);
  const channels =
    hex.length <= 4
      ? [0, 1, 2].map((index) => parseInt(hex[index]!.repeat(2), 16))
      : [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
  const luminance =
    (channels[0]! * 299 + channels[1]! * 587 + channels[2]! * 114) / 1000;
  document.documentElement.style.setProperty(
    "--sv-on-accent",
    luminance > 155 ? "#171717" : "#ffffff",
  );
  document.documentElement.style.setProperty(
    "--sv-radius",
    theme.cornerRadius === "small"
      ? "0.5rem"
      : theme.cornerRadius === "medium"
        ? "1rem"
        : "1.5rem",
  );
  document.documentElement.style.setProperty(
    "--sv-control-radius",
    theme.cornerRadius === "small"
      ? "0.25rem"
      : theme.cornerRadius === "medium"
        ? "0.5rem"
        : "0.75rem",
  );
  document.documentElement.style.setProperty(
    "--sv-font",
    theme.fontChoice === "noto-sans-khmer"
      ? '"Noto Sans Khmer", "Inter", sans-serif'
      : '"Inter", "Noto Sans Khmer", sans-serif',
  );
  document.head
    .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute("content", resolved === "light" ? "#fafafa" : "#0a0a0a");
  return resolved;
}

export function ThemeProvider({
  theme,
  children,
}: {
  theme: SiteSettingsGroups["theme"];
  children: ReactNode;
}) {
  const platform = usePlatform();
  const [choice, setChoice] = useState<SiteThemeMode | null>(savedMode);
  const [telegramScheme, setTelegramScheme] = useState(platform.colorScheme);
  const [systemLight, setSystemLight] = useState(
    () => window.matchMedia("(prefers-color-scheme: light)").matches,
  );
  const mode = choice ?? (telegramScheme ?? theme.defaultTheme);
  const resolved = useMemo(
    () => (mode === "system" ? (telegramScheme ?? (systemLight ? "light" : "dark")) : mode),
    [mode, systemLight, telegramScheme],
  );
  useEffect(() => {
    return platform.onThemeChange(setTelegramScheme);
  }, [platform]);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const listener = () => setSystemLight(media.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);
  useEffect(() => {
    applyTheme(resolved, theme);
    document.documentElement.dataset.miniApp = String(platform.isMiniApp);
    document.documentElement.dataset.telegramTheme = String(platform.isMiniApp && !choice);
    const area = platform.safeArea();
    document.documentElement.style.setProperty("--tg-safe-top", `${area.top}px`);
    document.documentElement.style.setProperty("--tg-safe-bottom", `${area.bottom}px`);
    document.documentElement.style.setProperty("--tg-safe-left", `${area.left}px`);
    document.documentElement.style.setProperty("--tg-safe-right", `${area.right}px`);
    if (platform.themeParams.background) document.documentElement.style.setProperty("--tg-bg", platform.themeParams.background);
    if (platform.themeParams.text) document.documentElement.style.setProperty("--tg-text", platform.themeParams.text);
    if (platform.themeParams.accent) document.documentElement.style.setProperty("--tg-accent", platform.themeParams.accent);
    platform.setHeaderColor(platform.themeParams.background ?? (resolved === "dark" ? "#12123a" : "#f5f6ff"));
  }, [mode, theme, resolved, platform, choice]);
  const setMode = (next: SiteThemeMode) => {
    setChoice(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      /* Theme remains active for this visit. */
    }
  };
  return (
    <ThemeContext.Provider value={{ mode, resolved, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("ThemeProvider is missing");
  return context;
}
