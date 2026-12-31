import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

test("profile menu appears above the sticky public navbar", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test", refreshToken: "test" }));
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    if (path === "/site/config") return json({ version: 1, groups: defaultSiteSettings });
    if (path === "/auth/me") return json({ id: "00000000-0000-4000-8000-000000000001", email: "admin@example.com", role: "admin", locale: "en", permissions: ["media.manage"] });
    if (path === "/catalog/home") return json({ featured: [], trending: [], new: [], continueWatching: [] });
    if (path === "/catalog/genres/tree") return json([]);
    if (path === "/catalog/search") return json({ items: [], total: 0, page: 1, limit: 20, facets: { genres: [], years: [], countries: [], qualities: [] } });
    return json([]);
  });

  await page.goto("/series");
  await page.getByRole("button", { name: "Profile" }).click();
  const menu = page.locator("[data-slot=dropdown-menu-content]");
  await expect(menu.getByText("admin@example.com")).toBeVisible();
  expect(await menu.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const x = rect.left + Math.min(rect.width / 2, 40);
    const y = rect.top + 8;
    return element.contains(document.elementFromPoint(x, y));
  })).toBe(true);
});
