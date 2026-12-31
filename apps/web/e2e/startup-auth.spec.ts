import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

const admin = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "admin@example.com",
  role: "admin",
  locale: "en",
  permissions: ["files.read", "analytics.view", "settings.manage"],
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};
const config = { version: 1, groups: defaultSiteSettings };

test("album login uses a standalone screen and returns to the album", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("streamvault.language", "en"));
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    if (path === "/site/config") return json(config);
    if (path === "/auth/login") return json({ accessToken: "test", refreshToken: "test", user: admin });
    if (path === "/auth/me") return json(admin);
    if (path === "/albums/return-test") return json({ id: "album", slug: "return-test", title: "Return Test", description: "", albumDate: null, publishedAt: "2026-12-29T00:00:00.000Z", rating: "general", photoCount: 0, videoCount: 0, model: { id: "model", slug: "model", name: "Model", avatarUrl: null }, categories: [] });
    if (path === "/albums/return-test/items") return json({ items: [], nextCursor: null });
    return json([]);
  });
  await page.goto("/album/return-test?view=stack&type=video");
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await expect(page.locator(".sv-navbar")).toHaveCount(0);
  await expect(page.locator(".sv-bottom-nav")).toHaveCount(0);
  await page.getByRole("textbox", { name: /email/i }).fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("Password123!");
  await page.getByRole("button", { name: /log in|sign in/i }).click();
  await expect(page).toHaveURL(/\/album\/return-test\?view=stack&type=video/);
  await expect(page.getByRole("heading", { name: "Return Test" })).toBeVisible();
});

test("startup waits for the API and offers retry", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("streamvault.language", "en"));
  let ready = false;
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    if (new URL(route.request().url()).pathname === "/site/config") {
      return ready ? route.fulfill({ contentType: "application/json", body: JSON.stringify(config) }) : route.fulfill({ status: 503, body: "unavailable" });
    }
    return route.fulfill({ contentType: "application/json", body: "[]" });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "The server is still starting" })).toBeVisible();
  await expect(page.locator(".sv-navbar")).toHaveCount(0);
  ready = true;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".sv-navbar")).toBeVisible();
});

test("register is standalone and a temporary API outage keeps the session", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("streamvault.language", "en"));
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const value = path === "/site/config" ? config : [];
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
  });
  await page.goto("/register");
  await expect(page.locator(".sv-navbar")).toHaveCount(0);
  await expect(page.locator(".sv-bottom-nav")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /create|register|join/i })).toBeVisible();

  await page.addInitScript(() => localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test", refreshToken: "test" })));
  let ready = false;
  await page.route(/http:\/\/localhost:3000\/auth\/me/, (route) =>
    ready ? route.fulfill({ contentType: "application/json", body: JSON.stringify(admin) }) : route.fulfill({ status: 503, body: "unavailable" }),
  );
  await page.reload();
  await expect(page.getByRole("heading", { name: "The server is still starting" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("streamvault.auth"))).not.toBeNull();
  ready = true;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.locator(".sv-navbar")).toBeVisible();
});

test("admin header links to the website", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test", refreshToken: "test" }));
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const value = path === "/site/config" ? config : path === "/auth/me" ? admin : [];
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
  });
  await page.goto("/admin");
  await page.getByRole("link", { name: "View website" }).click();
  await expect(page).toHaveURL("/");
});
