import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

const job = {
  id: "00000000-0000-4000-8000-000000000001",
  queue: "probe",
  bullJobId: "job-1",
  type: "probe",
  targetId: null,
  status: "active",
  progress: 42,
  error: null,
  attempts: 1,
  createdAt: "2026-12-29T00:00:00.000Z",
  startedAt: "2026-12-29T00:01:00.000Z",
  finishedAt: null,
};

test("jobs list and detail render progress without a React error", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("streamvault.language", "en");
    localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test", refreshToken: "test" }));
  });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (value: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(value) });
    if (path === "/site/config") return json({ version: 1, groups: defaultSiteSettings });
    if (path === "/auth/me") return json({ id: "admin", email: "admin@example.com", role: "admin", locale: "en", permissions: ["analytics.view"] });
    if (path === "/admin/jobs") return json({ items: [job], total: 1, page: 1, pageSize: 20, failedCount: 0, unfinishedCount: 1, recentFailed: [], queues: ["probe"] });
    if (path === `/admin/jobs/${job.id}`) return json(job);
    return json([]);
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && (message.text().includes("Invalid hook call") || message.text().includes("hasn't mounted yet"))) {
      errors.push(message.text());
    }
  });
  await page.goto("/admin/jobs");
  await expect(page.getByText("42%", { exact: true })).toBeVisible();
  await page.getByRole("row").filter({ hasText: "probe" }).click();
  await expect(page.getByText("42%", { exact: true })).toHaveCount(2);
  expect(errors).toEqual([]);
});
