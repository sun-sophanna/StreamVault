import type { AppPlatform } from "./types";

export const browserPlatform: AppPlatform = {
  isMiniApp: false,
  initData: null,
  startParam: null,
  colorScheme: null,
  onThemeChange: () => () => undefined,
  themeParams: {},
  ready() {},
  expand() {},
  setHeaderColor() {},
  haptic() {},
  backButton: { show: () => () => undefined, hide() {} },
  mainButton: { show: () => () => undefined, hide() {} },
  async share(url, text) {
    if (navigator.share) await navigator.share({ url, text });
    else await navigator.clipboard.writeText(url);
  },
  openLink(url) { window.open(url, "_blank", "noopener,noreferrer"); },
  safeArea: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  async fullscreen(element) { await element?.requestFullscreen(); },
};
