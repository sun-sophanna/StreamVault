import { createContext, useContext } from "react";
import { browserPlatform } from "./browser";
import type { AppPlatform } from "./types";

export const PlatformContext = createContext<AppPlatform>(browserPlatform);
export const usePlatform = () => useContext(PlatformContext);

function telegramLaunch(): boolean {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return hash.has("tgWebAppPlatform") && hash.has("tgWebAppData");
}

export async function detectPlatform(): Promise<AppPlatform> {
  if (!telegramLaunch()) return browserPlatform;
  try {
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js?65";
    script.async = true;
    document.head.append(script);
    const { createTelegramPlatform } = await import("./telegram");
    return await createTelegramPlatform();
  } catch {
    return browserPlatform;
  }
}
