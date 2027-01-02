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
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test", refreshToken: "test" }));
  });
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
    if (url.pathname === "/auth/me")
      return json({ id, email: "viewer@example.com", role: "viewer", locale: "en", permissions: ["files.read"] });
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
  await page.evaluate(() => localStorage.setItem("streamvault.theme", "light"));
  await page.reload();
  const card = page.locator('a[href="/album/golden-hour"]');
  await expect(card).toBeVisible();
  await expect(card.locator(".sv-album-avatar")).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(card.locator(".sv-album-media-overlay").first()).toHaveCSS("color", "rgb(255, 255, 255)");
  const titleColor = await card.getByText("Golden Hour", { exact: true }).evaluate((element) => getComputedStyle(element).color);
  expect(titleColor).not.toBe("rgb(255, 255, 255)");
  await card.click();
  await page.getByRole("button", { name: "Videos 1" }).click();
  await page.getByRole("button", { name: "Golden Hour 1" }).click();
  const player = page.locator(".sv-album-lightbox-player");
  await expect(player).toBeVisible();
  await expect(player.getByRole("img", { name: "Clip" })).toHaveAttribute("src", new RegExp(`/files/${id}/image`));
  await expect(player.getByRole("img", { name: "Clip" })).toHaveCSS("object-fit", "contain");
  const ratio = await player.evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return width / height;
  });
  expect(ratio).toBeGreaterThan(0.75);
  expect(ratio).toBeLessThan(0.85);
});

test("guests are sent to sign in before opening an album", async ({ page }) => {
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = path === "/site/config"
      ? { version: 1, groups: defaultSiteSettings }
      : path === "/albums/golden-hour"
        ? album
        : [];
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.goto("/album/golden-hour");
  await expect(page).toHaveURL(/\/login\?returnTo=%2Falbum%2Fgolden-hour$/);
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
    const url = new URL(route.request().url());
    const path = url.pathname;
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
    if (path === "/admin/albums") {
      if (url.searchParams.has("status") && !url.searchParams.get("status"))
        return route.fulfill({ status: 400, contentType: "application/json", body: "{}" });
      return json({
        items: [{ id, slug: album.slug, title: { en: album.title, km: "" }, status: "published", rating: "general" }],
        total: 1,
        page: 1,
        limit: 20,
      });
    }
    if (path === "/admin/albums/models" || path === "/admin/albums/categories")
      return json({ items: [], total: 0, page: 1, limit: 100 });
    if (path === "/telegram/browser/folders")
      return json([{ id: "all", title: "All chats", emoji: null }]);
    if (path === "/telegram/browser/folders/all/chats")
      return json({ items: [{ id: "chat-1", title: "Gallery chat", type: "channel", isForum: false, memberCount: null, lastMessageDate: null, hasAvatar: false, avatarUrl: null }], nextCursor: null });
    if (path === "/telegram/browser/chats/chat-1/media")
      return json({ items: [
        { type: "media", chatId: "chat-1", messageId: 1, kind: "photo", width: 500, height: 500, duration: null, size: 1000, mime: "image/jpeg", caption: "Photo", date: new Date().toISOString(), thumbnailUrl: `/files/${id}/image`, previewUrl: `/files/${id}/image`, alreadyInLibrary: false, groupedId: null },
        { type: "media", chatId: "chat-1", messageId: 2, kind: "video", width: 500, height: 500, duration: 5, size: 1000, mime: "video/mp4", caption: "Video", date: new Date().toISOString(), thumbnailUrl: `/files/${id}/image`, previewUrl: `/files/${id}/image`, alreadyInLibrary: false, groupedId: null },
      ], nextCursor: null });
    if (path === "/telegram/browser/add")
      return json({ results: [{ chatId: "chat-1", messageId: 1, status: "added", fileId: id }] });
    if (path === "/admin/jobs")
      return json({ items: [], unfinishedCount: 0, total: 0 });
    if (path === `/files/${id}`)
      return json({ id, name: "Chosen photo.jpg", mime: "image/jpeg", status: "ready", thumbnailFileId: null });
    if (path === `/files/${id}/image`)
      return route.fulfill({ contentType: "image/png", body: png });
    if (path === "/files")
      return json({ items: [], total: 0, page: 1, limit: 20, pages: 0 });
    return json([]);
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/admin/albums");
  await expect(page.getByRole("heading", { name: "Albums" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Golden Hour" })).toBeVisible();
  await page.getByRole("tab", { name: "Models" }).click();
  await page.getByRole("button", { name: "Create model" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Choose photo from Telegram" }).first().click();
  await page.getByRole("button", { name: /Gallery chat/ }).click();
  await expect(page.getByRole("button", { name: "Open media viewer: Photo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open media viewer: Video" })).toHaveCount(0);
  await page.getByRole("button", { name: "Open media viewer: Photo" }).click();
  await page.getByRole("button", { name: "Choose", exact: true }).click();
  await expect(page.getByText("Chosen photo.jpg")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Albums" }).click();
  await page.getByRole("link", { name: "Create album" }).click();
  await expect(page).toHaveURL(/\/admin\/albums\/new/);
  expect(errors).toEqual([]);
});
