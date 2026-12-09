import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SiteSettingsGroups, SiteThemeMode } from "@streamvault/shared";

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
    luminance > 155 ? "#17151f" : "#ffffff",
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
    "--sv-font",
    theme.fontChoice === "noto-sans-khmer"
      ? '"Noto Sans Khmer", "Inter", sans-serif'
      : '"Inter", "Noto Sans Khmer", sans-serif',
  );
  document.head
    .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute("content", resolved === "light" ? "#f8f8fb" : "#09090d");
  return resolved;
}

export function ThemeProvider({
  theme,
  children,
}: {
  theme: SiteSettingsGroups["theme"];
  children: ReactNode;
}) {
  const [choice, setChoice] = useState<SiteThemeMode | null>(savedMode);
  const [systemLight, setSystemLight] = useState(
    () => window.matchMedia("(prefers-color-scheme: light)").matches,
  );
  const mode = choice ?? theme.defaultTheme;
  const resolved = useMemo(
    () => (mode === "system" ? (systemLight ? "light" : "dark") : mode),
    [mode, systemLight],
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const listener = () => setSystemLight(media.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);
  useEffect(() => {
    applyTheme(mode, theme);
  }, [mode, theme, resolved]);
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
