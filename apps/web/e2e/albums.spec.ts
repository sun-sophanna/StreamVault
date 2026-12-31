import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

const id = "00000000-0000-4000-8000-000000000001";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL9sAAAAASUVORK5CYII=",
  "base64",
);
const item = (kind: "image" | "video", index: number) => ({
  id: `item-${index}`,
  kind,
  caption: kind === "image" ? "Scene" : "Clip",
  thumbnailUrl: `/files/${id}/image`,
  previewUrl:
    kind === "image" ? `/files/${id}/image` : `/stream/${id}?token=test`,
  durationSec: kind === "video" ? 32 : null,
  width: 720,
  height: 900,
  blurhash: null,
});
const album = {
  id,
  slug: "golden-hour",
  title: "Golden Hour",
  description: "An album",
  albumDate: "2026-12-28",
  rating: "general",
  publishedAt: new Date().toISOString(),
  coverUrl: `/files/${id}/image`,
  coverBlurhash: null,
  model: { id, slug: "amara", name: "Amara", avatarUrl: null },
  categories: [{ id, slug: "fashion", name: "Fashion" }],
  photoCount: 2,
  videoCount: 1,
  previewItems: [item("image", 1), item("video", 2), item("image", 3)],
};

test("album opens, filters videos, and displays the lightbox", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("streamvault.language", "en"),
  );
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const url = new URL(route.request().url());
    const json = (value: unknown) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(value),
      });
    if (url.pathname === "/site/config")
      return json({
        version: 1,
        groups: {
          ...defaultSiteSettings,
          albums: { enabled: true, showInMenu: true, requireAgeGate: true },
        },
      });
    if (
      url.pathname === "/catalog/genres" ||
      url.pathname === "/catalog/genres/tree" ||
      url.pathname === "/catalog/search/trending"
    )
      return json([]);
    if (url.pathname === "/albums/categories")
      return json([{ id, slug: "fashion", name: "Fashion", count: 1 }]);
    if (url.pathname === "/models")
      return json([
        {
          id,
          slug: "amara",
          name: "Amara",
          bio: "",
          avatarUrl: null,
          coverUrl: null,
          albumCount: 1,
        },
      ]);
    if (url.pathname === "/albums")
      return json({ items: [album], nextCursor: null });
    if (url.pathname === "/albums/golden-hour") return json(album);
    if (url.pathname === "/albums/golden-hour/items")
      return json({
        items:
          url.searchParams.get("type") === "video"
            ? [item("video", 2)]
            : album.previewItems,
        nextCursor: null,
      });
    if (url.pathname.startsWith("/files/"))
      return route.fulfill({ contentType: "image/png", body: png });
    return json({});
  });
  await page.goto("/albums");
  await expect(page.getByRole("link", { name: "Golden Hour" })).toBeVisible();
  await page.getByRole("link", { name: "Golden Hour" }).click();
  await expect(page).toHaveURL(/\/album\/golden-hour/);
  await page.getByRole("button", { name: "Videos 1" }).click();
  await expect(
    page.getByRole("button", { name: "Golden Hour 1" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Golden Hour 1" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").getByText("1 / 1")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/albums");
  await expect(page.getByRole("link", { name: "Golden Hour" })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(376);
});

test("admin albums management opens its tabs and editor", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem(
      "streamvault.auth",
      JSON.stringify({ accessToken: "test", refreshToken: "test" }),
    );
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (value: unknown) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify(value),
      });
    if (path === "/site/config")
      return json({ version: 1, groups: defaultSiteSettings });
    if (path === "/auth/me")
      return json({
        id,
        email: "admin@example.com",
        role: "admin",
        locale: "en",
        permissions: [
          "albums.manage",
          "files.read",
          "files.write",
          "settings.manage",
          "users.manage",
          "roles.manage",
        ],
        createdAt: "2025-01-01",
        updatedAt: "2025-01-01",
      });
    if (path === "/admin/albums")
      return json({ items: [], total: 0, page: 1, limit: 20 });
    if (path === "/admin/albums/models" || path === "/admin/albums/categories")
      return json({ items: [], total: 0, page: 1, limit: 100 });
    if (path === "/admin/jobs")
      return json({ items: [], unfinishedCount: 0, total: 0 });
    if (path === "/files")
      return json({ items: [], total: 0, page: 1, limit: 20, pages: 0 });
    return json([]);
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin/albums");
  await expect(page.getByRole("heading", { name: "Albums" })).toBeVisible();
  await page.getByRole("tab", { name: "Models" }).click();
  await page.getByRole("button", { name: "Create model" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Albums" }).click();
  await page.getByRole("link", { name: "Create album" }).click();
  await expect(page).toHaveURL(/\/admin\/albums\/new/);
  expect(errors).toEqual([]);
});
