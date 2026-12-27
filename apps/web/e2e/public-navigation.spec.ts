import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

test("public navigation works on phone, tablet, and desktop", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("streamvault.language", "en"));
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const url = new URL(route.request().url());
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    if (url.pathname === "/site/config") return json({ version: 1, groups: defaultSiteSettings });
    if (url.pathname === "/catalog/genres" || url.pathname === "/catalog/genres/tree" || url.pathname === "/catalog/search/trending") return json([]);
    if (url.pathname === "/catalog/search") return json({ items: [], total: 0, nextCursor: null });
    return json({});
  });

  for (const width of [375, 820]) {
    await page.setViewportSize({ width, height: 820 });
    if (width === 820) await page.evaluate(() => localStorage.setItem("streamvault.theme", "light"));
    await page.goto("/search");
    const tabs = page.locator(".sv-bottom-nav");
    await expect(tabs).toBeVisible();
    await expect(tabs.getByRole("link", { name: "Search" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("link", { name: "Movies" })).toBeVisible();
    await page.getByRole("button", { name: "Browse" }).click();
    await expect(page.getByRole("dialog").getByRole("link", { name: "Series" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tabs).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
  }

  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto("/search");
  await expect(page.locator(".sv-bottom-nav")).not.toBeVisible();
  await expect(page.locator(".sv-desktop-nav")).toBeVisible();
});
