import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

const shortTitle = "Dawn";
const longTitle = "A Very Long Movie Title That Should Always Stop After Two Lines Even On A Small Phone Screen";

test("hero slides keep one height and limit long titles to two lines", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("streamvault.language", "en"));
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const url = new URL(route.request().url());
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    if (url.pathname === "/site/config") return json({ version: 1, groups: defaultSiteSettings });
    if (url.pathname === "/catalog/home") {
      const media = (title: string, index: number) => ({
        id: String(index), slug: `hero-${index}`, title, type: "movie", year: 2026,
        rating: 8, description: "A short description.", posterFileId: null,
        backdropFileId: null, fileId: null, createdAt: new Date().toISOString(), locale: "en",
      });
      return json({ featured: [media(shortTitle, 1), media(longTitle, 2)], trending: [], new: [], continueWatching: [] });
    }
    if (url.pathname === "/catalog/genres") return json([]);
    if (url.pathname.startsWith("/catalog/media/")) return json({ gallery: [], genres: [] });
    return json([]);
  });

  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const banners = page.locator(".hero-banner");
    await expect(banners).toHaveCount(2);
    const heights = await banners.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().height));
    expect(heights[0]).toBe(heights[1]);
    expect(heights[0]).toBe(width < 640 ? 420 : 430);
    const title = banners.getByRole("heading", { name: longTitle, includeHidden: true });
    const lines = await title.evaluate((element) => {
      const style = getComputedStyle(element);
      return element.getBoundingClientRect().height / Number.parseFloat(style.lineHeight);
    });
    expect(lines).toBeLessThanOrEqual(2.1);
  }
});
