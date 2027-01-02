import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

const dashboard = {
  totals: { titles: 24, files: 120, uploads: 5, plays: 452 },
  channels: [{ id: "storage", title: "Storage", usedBytes: "104857600", isActive: true }],
  plays: [{ day: "2027-01-01", count: 12 }, { day: "2027-01-02", count: 18 }],
  topTitles: [{ id: "title-1", title: "Golden Hour", plays: 42 }],
  recentUploads: [],
  failedJobs: [],
};

test("Classic admin dashboard keeps its compact panels across screen sizes", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    if (!localStorage.getItem("streamvault.theme")) localStorage.setItem("streamvault.theme", "dark");
    localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test", refreshToken: "test" }));
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const value = path === "/site/config" ? { version: 1, groups: defaultSiteSettings }
      : path === "/auth/me" ? { id: "admin", email: "admin@example.com", role: "admin", locale: "en", permissions: ["analytics.view", "files.read", "files.write", "albums.manage"] }
      : path === "/admin/dashboard" ? dashboard
      : path === "/health" ? { status: "ok", checks: { database: "up", redis: "up", telegram: "up" } }
      : path === "/admin/jobs" ? { items: [], total: 0, failedCount: 0, recentFailed: [] }
      : [];
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
  });
  await page.goto("/admin?style=classic");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.locator(".sv-admin-sidebar-search")).toBeVisible();
  await expect(page.locator(".sv-admin-content")).toHaveCSS("border-top-width", "1px");
  await expect(page.locator(".sv-admin-shell")).toHaveCSS("background-color", "rgb(16, 13, 22)");
  await page.screenshot({ path: testInfo.outputPath("classic-admin-desktop.png"), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".sv-admin-content")).toHaveCSS("border-top-width", "0px");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("classic-admin-mobile.png"), fullPage: true });

  await page.evaluate(() => localStorage.setItem("streamvault.theme", "light"));
  await page.reload();
  await expect(page.locator(".sv-admin-shell")).toHaveCSS("background-color", "rgb(246, 244, 249)");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("classic-admin-light.png"), fullPage: true });

  await page.goto("/admin?style=pop");
  await expect(page.locator("html")).toHaveAttribute("data-style", "pop");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
});
