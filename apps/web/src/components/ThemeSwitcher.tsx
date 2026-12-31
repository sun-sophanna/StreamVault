import { useTranslation } from "react-i18next";
import { useTheme } from "../features/settings/ThemeProvider";

export function ThemeSwitcher() {
  const { t } = useTranslation("common");
  const { mode, setMode } = useTheme();
  const next = mode === "dark" ? "light" : mode === "light" ? "system" : "dark";
  const label = t("theme.change", { mode: t(`theme.${next}`) });
  return (
    <button
      type="button"
      onClick={() => setMode(next)}
      aria-label={label}
      title={label}
      className="grid size-9 place-items-center rounded-full border border-white/15 bg-white/5 text-sm text-foreground transition hover:bg-white/10"
    >
      {mode === "dark" ? "☾" : mode === "light" ? "☀" : "◐"}
    </button>
  );
}
