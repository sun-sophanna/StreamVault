import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  use: { baseURL: "http://localhost:5174", channel: "chrome", headless: true },
  webServer: {
    command: "pnpm exec vite --host 127.0.0.1 --port 5174 --force",
    env: { VITE_CACHE_DIR: "node_modules/.vite-e2e" },
    url: "http://localhost:5174",
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
  },
  workers: 1,
  timeout: 45_000,
});
