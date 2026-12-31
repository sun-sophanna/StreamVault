const configuredUrl = import.meta.env.VITE_API_URL?.trim();
const fallbackOrigin = import.meta.env.DEV
  ? "http://localhost:3000"
  : typeof window !== "undefined"
    ? window.location.origin
    : "http://localhost:3000";

export const apiBaseUrl = (() => {
  if (!configuredUrl) return fallbackOrigin;
  try {
    const url = new URL(configuredUrl, fallbackOrigin);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString().replace(/\/$/, "")
      : fallbackOrigin;
  } catch {
    return fallbackOrigin;
  }
})();
