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

test("saving a feed title updates My List and can be undone", async ({ page }) => {
  let saved = false;
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test-access", refreshToken: "test-refresh" }));
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const url = new URL(route.request().url());
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    const title = { id, slug: "test-title", type: "movie", title: "Test title", description: "A quiet story", year: 2025, posterFileId: null, backdropFileId: null, fileId: null, rating: null, createdAt: new Date().toISOString() };
    if (url.pathname === "/site/config") return json({ version: 1, groups: defaultSiteSettings });
    if (url.pathname === "/auth/me") return json({ id: "viewer", email: "viewer@example.com", role: "viewer", locale: "en", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    if (url.pathname === "/catalog/genres" || url.pathname === "/catalog/genres/tree" || url.pathname === "/catalog/search/trending") return json([]);
    if (url.pathname === "/catalog/timeline/categories") return json({ all: 1, movies: 1, series: 0, genres: [], collections: [] });
    if (url.pathname === "/catalog/timeline") return json({ items: [{ ...title, publishedAt: new Date().toISOString(), ageRating: null, qualityBadges: [], posterUrl: null, posterBlurhash: null, backdropUrl: null, backdropBlurhash: null, genres: [], album: [] }], nextCursor: null });
    if (url.pathname === "/favorites" && route.request().method() === "GET") return json(saved ? [title] : []);
    if (url.pathname === `/favorites/${id}/toggle` && route.request().method() === "POST") { saved = !saved; return json({ isFavorite: saved }); }
    return json({});
  });
  await page.goto("/feed");
  const add = page.getByRole("button", { name: "Add to My List" });
  await expect(add).toBeVisible();
  await add.click();
  await expect(page.getByRole("button", { name: "Remove from My List" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/my-list");
  await expect(page.getByText("Test title")).toBeVisible();
  await page.goto("/feed");
  await page.getByRole("button", { name: "Remove from My List" }).click();
  await expect(page.getByRole("button", { name: "Add to My List" })).toHaveAttribute("aria-pressed", "false");
});

test("scrolling away keeps the inline player in its card", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test-access", refreshToken: "test-refresh" }));
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const url = new URL(route.request().url());
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    if (url.pathname === "/site/config") return json({ version: 1, groups: defaultSiteSettings });
    if (url.pathname === "/auth/me") return json({ id: "viewer", email: "viewer@example.com", role: "viewer", locale: "en", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    if (url.pathname === "/favorites" || url.pathname === "/watch/continue" || url.pathname === "/catalog/genres" || url.pathname === "/catalog/genres/tree" || url.pathname === "/catalog/search/trending") return json([]);
    if (url.pathname === "/catalog/timeline/categories") return json({ all: 4, movies: 4, series: 0, genres: [], collections: [] });
    if (url.pathname === "/catalog/timeline") return json({ items: [0, 1, 2, 3].map((index) => ({ id: `00000000-0000-4000-8000-00000000000${index + 1}`, slug: `test-${index}`, type: "movie", title: `Test ${index}`, description: "A quiet story", year: 2025, ageRating: null, rating: null, qualityBadges: [], publishedAt: new Date().toISOString(), posterUrl: null, posterBlurhash: null, backdropUrl: null, backdropBlurhash: null, genres: [], album: [{ id: `main-${index}`, fileId: id, kind: "video", source: "main", episodeId: null, thumbnailUrl: null, previewUrl: null, blurhash: null, width: 1280, height: 720, durationSec: 90, caption: "" }] })), nextCursor: null });
    if (url.pathname === "/catalog/media/test-0") return json({ id, slug: "test-0", type: "movie", title: "Test 0", fileId: id, subtitles: [], posterFileId: null, backdropFileId: null });
    if (url.pathname === `/stream/${id}/token`) return json({ url: `/stream/${id}?token=test` });
    if (url.pathname === `/stream/${id}`) return route.fulfill({ status: 404, body: "" });
    return json({});
  });
  await page.goto("/feed");
  await page.getByRole("button", { name: "Video 1" }).first().click();
  await expect(page.getByRole("button", { name: "Close player" })).toBeVisible();
  const heightBefore = await page.locator("article").first().evaluate((card) => card.getBoundingClientRect().height);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  await expect(page.getByRole("button", { name: "Close player" })).toHaveCount(1);
  const heightAfter = await page.locator("article").first().evaluate((card) => card.getBoundingClientRect().height);
  expect(Math.abs(heightAfter - heightBefore)).toBeLessThan(1);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByRole("button", { name: "Close player" })).toBeVisible();
});
