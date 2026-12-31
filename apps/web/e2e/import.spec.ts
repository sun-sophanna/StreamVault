import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

test("admin import loads and its tabs remain usable", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test", refreshToken: "test" }));
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    if (path === "/site/config") return json({ version: 1, groups: defaultSiteSettings });
    if (path === "/auth/me") return json({ id: "00000000-0000-4000-8000-000000000001", email: "admin@example.com", role: "admin", locale: "en", permissions: ["import.run", "files.read", "files.write", "analytics.view"] });
    if (path === "/telegram/link-status") return json({ linked: false, linkedAt: null });
    if (path === "/folders") return json([]);
    if (path === "/files/inbox") return json({ items: [], total: 0, page: 1, limit: 20, pages: 1 });
    if (path === "/admin/jobs") return json({ items: [], total: 0, unfinishedCount: 0 });
    return json([]);
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || message.text().includes("Base UI: A component that acts as a button")) {
      errors.push(message.text());
    }
  });
  await page.goto("/admin/import");
  await expect(page.getByRole("heading", { name: "Import media" })).toBeVisible();
  await page.getByRole("tab", { name: /Scan/ }).click();
  await expect(page.getByText("Scan an existing channel")).toBeVisible();
  await page.getByRole("button", { name: "From date" }).click();
  await expect(page.getByRole("grid")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: /Inbox/ }).click();
  await page.getByRole("tab", { name: /Scan/ }).click();
  await expect(page.getByText("Scan an existing channel")).toBeVisible();
  expect(errors).toEqual([]);
});
