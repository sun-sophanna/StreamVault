import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { LayoutStyle, SiteSettingsGroups } from "@streamvault/shared";
import { usePlatform } from "../../platform";

export const layoutStyleStorageKey = "streamvault.layoutStyle";
export const siteLayoutStyleStorageKey = "streamvault.siteLayoutStyle";

type LayoutStyleContextValue = {
  style: LayoutStyle;
  setStyle: (style: LayoutStyle) => void;
};

const LayoutStyleContext = createContext<LayoutStyleContextValue | null>(null);

export function validLayoutStyle(value: string | null | undefined): LayoutStyle | null {
  return value === "classic" || value === "pop" ? value : null;
}

function readSavedStyle(): LayoutStyle | null {
  try { return validLayoutStyle(localStorage.getItem(layoutStyleStorageKey)); }
  catch { return null; }
}

export function LayoutStyleProvider({ appearance, children }: { appearance: SiteSettingsGroups["appearance"]; children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const platform = usePlatform();
  const [choice, setChoice] = useState<LayoutStyle | null>(readSavedStyle);
  const fromUrl = validLayoutStyle(new URLSearchParams(location.search).get("style"));
  const siteStyle = platform.isMiniApp && appearance.miniAppStyle !== "inherit"
    ? appearance.miniAppStyle : appearance.layoutStyle;
  const style = fromUrl ?? choice ?? siteStyle ?? "classic";
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.style = style;
    try { localStorage.setItem(siteLayoutStyleStorageKey, siteStyle); } catch { /* Storage is optional. */ }
    for (const [name, value] of Object.entries(appearance.palette)) {
      root.style.setProperty(`--sv-pop-${name}`, value);
    }
  }, [appearance.palette, siteStyle, style]);
  const value = useMemo<LayoutStyleContextValue>(() => ({
    style,
    setStyle(next) {
      setChoice(next);
      try { localStorage.setItem(layoutStyleStorageKey, next); } catch { /* Choice lasts for this visit. */ }
      if (fromUrl) {
        const params = new URLSearchParams(location.search);
        params.delete("style");
        void navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true });
      }
    },
  }), [style, fromUrl, location, navigate]);
  return <LayoutStyleContext.Provider value={value}>{children}</LayoutStyleContext.Provider>;
}

export function useLayoutStyle(): LayoutStyleContextValue {
  const context = useContext(LayoutStyleContext);
  if (!context) throw new Error("LayoutStyleProvider is missing");
  return context;
}
