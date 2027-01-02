import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

const id = "00000000-0000-4000-8000-000000000001";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL9sAAAAASUVORK5CYII=", "base64");
const album = {
  id, slug: "stack-test", title: "Stack Test", description: "", albumDate: null,
  rating: "general", publishedAt: new Date().toISOString(), coverUrl: null, coverBlurhash: null,
  model: { id, slug: "model", name: "Model", avatarUrl: null }, categories: [],
  photoCount: 2, videoCount: 0, previewItems: [],
};
const items = [1, 2].map((index) => ({
  id: `photo-${index}`, kind: "image", caption: `Photo ${index}`,
  thumbnailUrl: `/files/${id}/image`, previewUrl: `/files/${id}/image`,
  largeUrl: `/files/${id}/image`, durationSec: null, width: 800, height: 600, blurhash: "LEHV6nWB2yk8pyo0adR*.7kCMdnj",
}));

test("stack album expands, previews, and navigates by keyboard", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test", refreshToken: "test" }));
    localStorage.setItem("albums.view", "grid");
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    if (path === "/site/config") return json({ version: 1, groups: { ...defaultSiteSettings, albums: { enabled: true, showInMenu: true, requireAgeGate: false, defaultView: "grid" } } });
    if (path === "/auth/me") return json({ id, email: "viewer@example.com", role: "viewer", locale: "en", permissions: ["files.read"] });
    if (path === "/albums/stack-test") return json(album);
    if (path === "/albums/stack-test/items") return json({ items, nextCursor: null });
    if (path.startsWith("/files/")) return route.fulfill({ contentType: "image/png", body: png });
    return json([]);
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/album/stack-test?view=stack");
  const stack = page.getByRole("button", { name: /Open album, 2 photos/ });
  await expect(stack).toBeVisible();
  await expect(stack.locator("span[style*='background-image']").first()).toHaveCSS("background-repeat", "no-repeat");
  await expect(stack.locator("span[style*='background-image']").first()).toHaveCSS("background-size", "cover");
  await stack.click();
  const firstPhoto = page.getByRole("button", { name: "Photo 1" });
  await expect(firstPhoto).toBeVisible();
  await expect(firstPhoto).toHaveCSS("background-repeat", "no-repeat");
  await expect(firstPhoto).toHaveCSS("background-size", "cover");
  await page.getByRole("button", { name: "Photo 1" }).click();
  await expect(page.getByRole("dialog").getByText("1 / 2")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog").getByText("2 / 2")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(stack).toBeVisible();
  await page.getByRole("button", { name: "Grid", exact: true }).click();
  await expect(page).toHaveURL(/view=grid/);
  await page.getByRole("button", { name: "Stack", exact: true }).click();
  await expect(stack).toBeVisible();
  await expect(page).toHaveURL(/view=stack/);
  expect(errors).toEqual([]);
});

test("stack video play control stays visible in light mode", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem("streamvault.theme", "light");
  });
  await page.route("**/site/config", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ version: 1, groups: defaultSiteSettings }),
  }));
  await page.goto("/dev/album-demo");
  await page.getByRole("button", { name: /Open album, 4 photos, 1 video/ }).click();
  const playControl = page.getByRole("button", { name: "Demo item 5" }).locator(".sv-album-media-overlay").first();
  await expect(playControl).toHaveCSS("color", "rgb(255, 255, 255)");
});
