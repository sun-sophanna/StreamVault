import { expect, test } from "@playwright/test";

const model = { id: "model-1", slug: "amara", name: "Amara" };
const album = {
  id: "album-1", slug: "golden-hour", title: "Golden Hour", description: "A portrait album",
  albumDate: null, rating: "general", publishedAt: "2027-01-01T00:00:00.000Z",
  photoCount: 1, videoCount: 0, model,
};

test("Personal Mode preview signs in, filters albums, and opens a Telegram item", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("streamvault.language", "en"));
  let refreshCount = 0;
  await page.route("http://127.0.0.1:8787/**", (route) => {
    const url = new URL(route.request().url());
    const json = (body: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/auth/login") return json({ accessToken: "preview-token", refreshToken: "refresh-1", user: { id: "owner-1", email: "owner@example.com", displayName: "Owner" } });
    if (url.pathname === "/auth/refresh") {
      refreshCount += 1;
      return json({ accessToken: "preview-token", refreshToken: `refresh-${refreshCount + 1}`, user: { id: "owner-1", email: "owner@example.com", displayName: "Owner" } });
    }
    if (url.pathname === "/auth/logout") return json({ ok: true });
    if (url.pathname === "/albums/home") return json({ categories: [{ id: "category-1", slug: "portrait", name: "Portrait", count: 1 }], models: [model], albums: { items: [album], nextCursor: null } });
    if (url.pathname === "/albums") return json({ items: url.searchParams.has("category") ? [album] : [album, { ...album, id: "album-2", slug: "city-lights", title: "City Lights" }], nextCursor: null });
    if (url.pathname === "/albums/golden-hour") return json(album);
    if (url.pathname === "/albums/golden-hour/items") return json({ items: [{ id: "item-1", kind: "image", caption: "Sunset", durationSec: null, nativeTelegramUrl: "https://t.me/c/123/45" }], nextCursor: null });
    return json({ message: "Unknown route" });
  });

  await page.goto("/personal-preview.html");
  await expect(page.getByRole("heading", { name: "Personal Mode preview" })).toBeVisible();
  await page.getByRole("textbox", { name: "Owner email" }).fill("owner@example.com");
  await page.getByLabel("Personal access key").fill("local-access-key");
  await page.getByRole("checkbox", { name: "Keep me signed in on this device" }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Signed in as Owner")).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("streamvault.personal.refresh"))).toBe("refresh-1");
  await page.reload();
  await expect(page.getByText("Signed in as Owner")).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("streamvault.personal.refresh"))).toBe("refresh-2");
  expect(refreshCount).toBe(1);
  await expect(page.getByRole("button", { name: /City Lights/ })).toBeVisible();
  await page.getByRole("button", { name: "Portrait (1)" }).click();
  await expect(page.getByRole("button", { name: /City Lights/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Golden Hour/ }).click();
  await expect(page.getByRole("heading", { name: "Golden Hour" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open in Telegram" })).toHaveAttribute("href", "https://t.me/c/123/45");
  const encrypted = await page.evaluate(async () => {
    const device = await import("../src/features/personal-mode/telegramDevice");
    await device.rememberTelegram({ apiId: 123, apiHash: "sample-hash", session: "sample-session" });
    return localStorage.getItem("streamvault.personal.telegram.encrypted");
  });
  expect(encrypted).not.toContain("sample-hash");
  const keyExtractable = await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("streamvault-personal-device", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const key = await new Promise<CryptoKey>((resolve, reject) => {
      const request = database.transaction("secrets", "readonly").objectStore("secrets").get("telegram-aes-key");
      request.onsuccess = () => resolve(request.result as CryptoKey);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return key.extractable;
  });
  expect(keyExtractable).toBe(false);
  await page.reload();
  await expect(page.getByRole("button", { name: "Reconnect saved Telegram" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("streamvault.personal.refresh"))).toBeNull();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("streamvault.personal.telegram.encrypted"))).toBeNull();
});

test("Personal Mode returns from an album link removed since the last visit", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("streamvault.language", "en"));
  await page.route("http://127.0.0.1:8787/**", (route) => {
    const url = new URL(route.request().url());
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname === "/auth/login") return json({ accessToken: "preview-token", refreshToken: "refresh-token", user: { id: "owner-1", email: "owner@example.com", displayName: "Owner" } });
    if (url.pathname === "/albums/home") return json({ categories: [], models: [], albums: { items: [album], nextCursor: null } });
    if (url.pathname === "/albums") return json({ items: [album], nextCursor: null });
    if (url.pathname === "/albums/removed-album") return json({ message: "Album not found" }, 404);
    if (url.pathname === "/albums/removed-album/items") return json({ items: [], nextCursor: null });
    return json({ message: "Unknown route" }, 404);
  });

  await page.goto("/personal-preview.html?album=removed-album");
  await page.getByRole("textbox", { name: "Owner email" }).fill("owner@example.com");
  await page.getByLabel("Personal access key").fill("local-access-key");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That album is no longer available. Here are the current albums.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Golden Hour/ })).toBeVisible();
  await expect(page).toHaveURL(/personal-preview\.html$/);
});
