import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

const id = "00000000-0000-4000-8000-000000000029";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL9sAAAAASUVORK5CYII=",
  "base64",
);
const detail = {
  id,
  type: "movie",
  slug: "compat-film",
  year: 2026,
  rating: 8.2,
  posterFileId: id,
  backdropFileId: id,
  fileId: id,
  createdAt: "2026-12-01T00:00:00.000Z",
  title: "Compatibility Film",
  originalTitle: "Compatibility Film",
  description: "A title with a gallery and a description that works in both styles.",
  locale: "en",
  runtimeMinutes: 94,
  country: "Cambodia",
  originalLanguage: "km",
  qualityBadges: ["HD"],
  ageRating: "PG-13",
  trailerUrl: null,
  trailerFileId: null,
  genres: [{ id, slug: "drama", name: "Drama" }],
  subtitles: [],
  gallery: [
    { id: "still-1", fileId: id, kind: "screenshot", caption: "First still", sortOrder: 0 },
    { id: "still-2", fileId: id, kind: "screenshot", caption: "Second still", sortOrder: 1 },
  ],
  people: [],
  tags: [],
};

test("title detail retains Classic and supports Pop on phone and desktop", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    if (!localStorage.getItem("streamvault.theme")) localStorage.setItem("streamvault.theme", "light");
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    if (path === "/site/config") return json({ version: 1, groups: defaultSiteSettings });
    if (path === "/catalog/media/compat-film") return json(detail);
    if (path === "/catalog/media") return json({ items: [], total: 0, page: 1, limit: 12 });
    if (path.startsWith("/files/")) return route.fulfill({ contentType: "image/png", body: png });
    if (path === "/auth/me") return json(null);
    return json([]);
  });

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    for (const style of ["classic", "pop"] as const) {
      await page.goto(`/title/compat-film${style === "pop" ? "?style=pop" : ""}`);
      await expect(page.locator("html")).toHaveAttribute("data-style", style);
      await expect(page.getByRole("heading", { name: "Compatibility Film", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Watch now" }).first()).toBeVisible();
      await expect(page.getByRole("heading", { name: "Screenshots" })).toBeVisible();
      await expect(page.locator(".sv-title-backdrop")).toHaveCSS("border-top-width", style === "pop" ? "3px" : "1px");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
      await page.screenshot({ path: test.info().outputPath(`title-${style}-${width}.png`), fullPage: true });
    }
  }

  await page.getByRole("button", { name: "Open fullscreen gallery" }).last().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("img", { name: "Second still" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => localStorage.setItem("streamvault.theme", "dark"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".sv-title-copy")).toHaveCSS("border-top-width", "3px");
});
