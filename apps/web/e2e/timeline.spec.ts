import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL9sAAAAASUVORK5CYII=", "base64");
const id = "00000000-0000-4000-8000-000000000001";

test("timeline loads, filters by a chip, and opens a lightbox", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("streamvault.language", "en"));
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const url = new URL(route.request().url());
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    if (url.pathname === "/site/config") return json({ version: 1, groups: defaultSiteSettings });
    if (url.pathname === "/catalog/genres" || url.pathname === "/catalog/genres/tree") return json([]);
    if (url.pathname === "/catalog/search/trending") return json([]);
    if (url.pathname === "/catalog/timeline/categories") return json({ all: 1, movies: 1, series: 0, genres: [{ id, slug: "drama", parentId: null, name: "Drama", count: 1 }], collections: [] });
    if (url.pathname === "/catalog/timeline") return json({ items: [{ id, slug: "test-title", type: "movie", title: "Test title", description: "A quiet story", year: 2025, ageRating: null, rating: "7.0", qualityBadges: ["HD"], publishedAt: new Date().toISOString(), posterUrl: null, posterBlurhash: null, backdropUrl: null, backdropBlurhash: null, genres: [{ id, slug: "drama", parentId: null, name: "Drama" }], album: [{ id: "photo-one", fileId: id, kind: "image", thumbnailUrl: `/files/${id}/image`, previewUrl: `/files/${id}/image`, blurhash: null, width: 1280, height: 720, durationSec: null, caption: "Scene" }] }], nextCursor: null });
    if (url.pathname.startsWith("/files/")) return route.fulfill({ contentType: "image/png", body: png });
    return json({});
  });
  await page.goto("/feed");
  await expect(page.getByRole("link", { name: "Test title" })).toBeVisible();
  await page.getByRole("button", { name: /Drama · 1/ }).first().click();
  await expect(page).toHaveURL(/genre=drama/);
  await page.getByRole("button", { name: "Photo 1" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").getByText("Scene")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.evaluate(() => { localStorage.setItem("streamvault.language", "km"); localStorage.setItem("streamvault.theme", "light"); });
  await page.reload();
  await expect(page.getByRole("link", { name: "Test title" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(376);
});
