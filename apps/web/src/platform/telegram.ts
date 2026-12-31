import * as sdk from "@telegram-apps/sdk-react";
import type { AppPlatform } from "./types";

export async function createTelegramPlatform(): Promise<AppPlatform> {
  sdk.init();
  if (sdk.mountMiniApp.isAvailable()) sdk.mountMiniApp();
  if (sdk.mountThemeParams.isAvailable()) sdk.mountThemeParams();
  if (sdk.mountViewport.isAvailable()) await sdk.mountViewport();
  sdk.bindThemeParamsCssVars.ifAvailable();
  sdk.bindViewportCssVars.ifAvailable();
  if (sdk.mountBackButton.isAvailable()) sdk.mountBackButton();
  if (sdk.mountMainButton.isAvailable()) sdk.mountMainButton();
  const params = sdk.retrieveLaunchParams();
  const theme = sdk.themeParamsState();
  return {
    isMiniApp: true,
    initData: sdk.retrieveRawInitData() ?? null,
    startParam: params.tgWebAppStartParam ?? new URLSearchParams(window.location.search).get("startapp"),
    colorScheme: sdk.isThemeParamsDark() ? "dark" : "light",
    onThemeChange(callback) { return sdk.isThemeParamsDark.sub((dark) => callback(dark ? "dark" : "light")); },
    themeParams: { background: theme.bgColor, text: theme.textColor, accent: theme.buttonColor },
    ready() { sdk.miniAppReady.ifAvailable(); },
    expand() { sdk.expandViewport.ifAvailable(); },
    setHeaderColor(color) { if (/^#[0-9a-f]{6}$/i.test(color)) sdk.setMiniAppHeaderColor.ifAvailable(color as `#${string}`); },
    haptic(kind = "selection") {
      if (kind === "selection") sdk.hapticFeedbackSelectionChanged.ifAvailable();
      else sdk.hapticFeedbackNotificationOccurred.ifAvailable(kind);
    },
    backButton: {
      show(onClick) { sdk.showBackButton.ifAvailable(); return sdk.onBackButtonClick.isAvailable() ? sdk.onBackButtonClick(onClick) : () => undefined; },
      hide() { sdk.hideBackButton.ifAvailable(); },
    },
    mainButton: {
      show(text, onClick) { sdk.setMainButtonParams.ifAvailable({ text, isVisible: true, isEnabled: true }); return sdk.onMainButtonClick.isAvailable() ? sdk.onMainButtonClick(onClick) : () => undefined; },
      hide() { sdk.setMainButtonParams.ifAvailable({ isVisible: false }); },
    },
    async share(url, text) { sdk.shareURL(url, text); },
    openLink(url) { sdk.openLink(url); },
    safeArea() { return sdk.viewportSafeAreaInsets(); },
    async fullscreen(element) {
      if (sdk.requestFullscreen.isAvailable()) await sdk.requestFullscreen();
      else await element?.requestFullscreen();
    },
  };
}
