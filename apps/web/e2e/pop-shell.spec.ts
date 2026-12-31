import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

test("Pop shell switches without changing the Classic default", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem("streamvault.theme", "light");
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const value = path === "/site/config"
      ? { version: 1, groups: defaultSiteSettings }
      : path === "/auth/me" ? null : [];
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
  });
  await page.goto("/missing");
  await expect(page.locator("html")).toHaveAttribute("data-style", "classic");
  await expect(page.locator(".sv-pop-marquee")).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("classic-desktop.png"), fullPage: true });
  await page.goto("/missing?style=pop");
  await expect(page.locator("html")).toHaveAttribute("data-style", "pop");
  await expect(page.locator(".sv-pop-marquee")).toBeVisible();
  await expect(page.locator(".sv-pop-footer")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("pop-desktop.png"), fullPage: true });
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Classic", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-style", "classic");
  await expect(page).not.toHaveURL(/style=pop/);
});

test("Pop mobile navigation keeps boxed controls visible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("streamvault.language", "en"));
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const value = path === "/site/config" ? { version: 1, groups: defaultSiteSettings } : [];
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
  });
  await page.goto("/missing?style=pop");
  await expect(page.locator(".sv-bottom-nav")).toBeVisible();
  await page.locator(".sv-mobile-trigger").click();
  await expect(page.locator(".sv-public-drawer")).toBeVisible();
  await expect(page.locator(".sv-public-drawer")).toHaveCSS("opacity", "1");
  await expect(page.locator(".sv-public-drawer .sv-nav-link").first()).toHaveCSS("border-top-width", "2px");
  await page.screenshot({ path: test.info().outputPath("pop-mobile.png"), fullPage: true });
});
