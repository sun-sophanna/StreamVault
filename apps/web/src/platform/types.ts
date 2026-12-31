export interface SafeArea { top: number; right: number; bottom: number; left: number }
export interface AppPlatform {
  isMiniApp: boolean;
  initData: string | null;
  startParam: string | null;
  colorScheme: "light" | "dark" | null;
  onThemeChange(callback: (scheme: "light" | "dark") => void): () => void;
  themeParams: { background?: string; text?: string; accent?: string };
  ready(): void;
  expand(): void;
  setHeaderColor(color: string): void;
  haptic(kind?: "selection" | "success" | "error"): void;
  backButton: { show(onClick: () => void): () => void; hide(): void };
  mainButton: { show(text: string, onClick: () => void): () => void; hide(): void };
  share(url: string, text?: string): Promise<void>;
  openLink(url: string): void;
  safeArea(): SafeArea;
  fullscreen(element?: HTMLElement): Promise<void>;
}
