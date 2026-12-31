export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

export const authExpiredEvent = "streamvault:auth-expired";
const storageKey = "streamvault.auth";
let memoryTokens: StoredTokens | null = null;

export function getTokens(): StoredTokens | null {
  if (memoryTokens) return memoryTokens;
  try {
    const value = localStorage.getItem(storageKey);
    if (!value) return null;
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "accessToken" in parsed &&
      "refreshToken" in parsed &&
      typeof parsed.accessToken === "string" &&
      typeof parsed.refreshToken === "string"
    ) {
      memoryTokens = {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
      };
      return memoryTokens;
    }
  } catch {
    return null;
  }
  return null;
}

export function setTokens(tokens: StoredTokens): void {
  memoryTokens = {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
  try {
    localStorage.setItem(storageKey, JSON.stringify(memoryTokens));
  } catch {
    // Keep the current session in memory when storage is unavailable.
  }
}

export function clearTokens(): void {
  memoryTokens = null;
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // The in-memory tokens have already been cleared.
  }
}
