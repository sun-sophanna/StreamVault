import { expect, test } from "@playwright/test";
import { defaultSiteSettings } from "@streamvault/shared";

const videoId = "00000000-0000-4000-8000-000000000001";
const mediaId = "00000000-0000-4000-8000-000000000002";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL9sAAAAASUVORK5CYII=", "base64");
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("create draft, upload three images, reorder, delete, undo, and reload", async ({ page }) => {
  type Image = { id: string; fileId: string; kind: string; sortOrder: number; translations: Array<{ locale: string; caption: string }> };
  const images: Image[] = [];
  const trash = new Map<string, Image>();
  let nextUpload = 100;
  let nextImage = 300;
  let draftCreated = false;
  let cornerRadius: "small" | "medium" | "large" = "large";
  await page.addInitScript(() => { localStorage.setItem("streamvault.auth", JSON.stringify({ accessToken: "test", refreshToken: "test" })); localStorage.setItem("streamvault.language", "en"); });
  await page.route(/http:\/\/localhost:3000\//, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const json = (value: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(value) });
    if (path === "/site/config") return json({ version: 1, groups: { ...defaultSiteSettings, theme: { ...defaultSiteSettings.theme, cornerRadius } } });
    if (path === "/auth/me") return json({ id: uuid(3), email: "admin@example.com", role: "admin", locale: "en", permissions: ["media.manage", "files.read", "files.write"], createdAt: "2025-01-01", updatedAt: "2025-01-01" });
    if (path.endsWith("/image") || path.endsWith("/thumbnail")) return route.fulfill({ status: 200, contentType: "image/png", body: png });
    if (path.startsWith("/files/") && method === "GET") return json({ id: path.split("/")[2], name: "image.png", size: "68", mime: path.includes(videoId) ? "video/mp4" : "image/png", status: "ready", folderId: null, durationSec: 100 });
    if (path === "/files") return json({ items: [], total: 0, page: 1, limit: 20, pages: 0 });
    if (path === `/admin/files/${videoId}/prefill`) return json({ status: "ready", fileId: videoId, fields: {} });
    if (path === "/admin/catalog/media" && method === "POST") { draftCreated = true; return json({ id: mediaId }, 201); }
    if (path === `/admin/catalog/media/${mediaId}` && method === "GET") return json({ id: mediaId, type: "movie", slug: "draft-gallery", fileId: videoId, year: null, rating: null, posterFileId: null, backdropFileId: null, status: "draft", isPublished: false, createdAt: "2025-01-01", genres: [], translations: [], seasons: [], subtitles: [] });
    if (path === `/admin/catalog/media/${mediaId}/images` && method === "GET") return json(images);
    if (path === `/admin/catalog/media/${mediaId}/images` && method === "POST") { const data = request.postDataJSON() as { fileId: string; kind: string }; const image: Image = { id: uuid(nextImage++), fileId: data.fileId, kind: data.kind, sortOrder: images.length, translations: [] }; images.push(image); return json(image, 201); }
    if (path.endsWith("/images/reorder") && method === "PATCH") { const { ids } = request.postDataJSON() as { ids: string[] }; images.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); images.forEach((row, index) => { row.sortOrder = index; }); return json(images); }
    if (path.includes("/captions/") && method === "PUT") { const parts = path.split("/"); const image = images.find((row) => row.id === parts[4]); const locale = parts[6]; const { caption } = request.postDataJSON() as { caption: string }; if (image) { image.translations = image.translations.filter((row) => row.locale !== locale).concat({ locale, caption }); } return json({ caption, locale }); }
    if (path.startsWith("/admin/catalog/images/") && method === "DELETE") { const id = path.split("/")[4]; const index = images.findIndex((row) => row.id === id); if (index >= 0) trash.set(id, images.splice(index, 1)[0]); return route.fulfill({ status: 204 }); }
    if (path.endsWith("/restore")) { const id = path.split("/")[4]; const image = trash.get(id); if (image) { images.splice(image.sortOrder, 0, image); trash.delete(id); } return json(image ?? {}, 201); }
    if (path === "/uploads" && method === "POST") return json({ id: uuid(nextUpload++) }, 201);
    if (/^\/uploads\/[^/]+$/.test(path) && method === "PATCH") return json({ status: "receiving" });
    if (path.endsWith("/complete")) return json({ id: uuid(Number(path.split("/")[2].slice(-12)) + 100), status: "ready" }, 202);
    if (path === "/admin/catalog/genres" || path === "/admin/catalog/tags" || path === "/admin/catalog/people" || path === "/admin/catalog/subtitles") return json([]);
    return json({});
  });
  await page.goto(`/admin/media/new?fileId=${videoId}`);
  await expect.poll(() => draftCreated).toBe(true);
  await page.getByRole("button", { name: /4\. Images/ }).click();
  await page.locator('input[type="file"][multiple]').setInputFiles(["one", "two", "three"].map((name) => ({ name: `${name}.png`, mimeType: "image/png", buffer: png })));
  await expect(page.getByText("3 images")).toBeVisible();
  const initial = images.map((row) => row.id);
  await page.getByRole("button", { name: "Reorder image 1" }).dragTo(page.getByRole("button", { name: "Reorder image 3" }), { steps: 20 });
  await expect.poll(() => images.map((row) => row.id).join(",")).not.toBe(initial.join(","));
  const reordered = images.map((row) => row.id);
  await page.getByRole("button", { name: "Image actions" }).first().click();
  await page.getByRole("menuitem", { name: "Edit caption" }).click();
  await page.getByRole("textbox", { name: "English caption" }).fill("A sunset scene");
  await page.getByRole("textbox", { name: "Khmer caption" }).fill("ទេសភាពថ្ងៃលិច");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(() => images[0]?.translations.length).toBe(2);
  await page.getByRole("button", { name: "Image actions" }).first().click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await expect(page.getByText("2 images")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("3 images")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /4\. Images/ }).click();
  await expect(page.getByText("3 images")).toBeVisible();
  expect(images.map((row) => row.id)).toEqual(reordered);
  expect(images[0]?.translations.find((row) => row.locale === "km")?.caption).toBe("ទេសភាពថ្ងៃលិច");
  for (const language of ["en", "km"]) {
    await page.evaluate((value) => localStorage.setItem("streamvault.language", value), language);
    await page.reload();
    await page.getByRole("button", { name: /4\./ }).click();
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      const clipped = await page.getByTestId("images-step").evaluate((root) =>
        Array.from(root.querySelectorAll("button"))
          .filter((button) => {
            const rect = button.getBoundingClientRect();
            return rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1 || button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1);
          })
          .map((button) => button.textContent?.trim() || button.getAttribute("aria-label") || "button"),
      );
      expect(clipped, `${language} at ${width}px`).toEqual([]);
      const wrapped = await page.getByTestId("images-step").evaluate((root) => Array.from(root.querySelectorAll("button")).flatMap((button) => {
        const lines = new Set<number>();
        const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          if (!walker.currentNode.textContent?.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(walker.currentNode);
          for (const rect of Array.from(range.getClientRects())) lines.add(Math.round(rect.top));
        }
        return lines.size > 1 ? [button.textContent?.trim() || "button"] : [];
      }));
      expect(wrapped, `button labels: ${language} at ${width}px`).toEqual([]);
      const actionClipped = await page.getByTestId("wizard-action-bar").evaluate((root) =>
        Array.from(root.querySelectorAll("button"))
          .filter((button) => {
            const rect = button.getBoundingClientRect();
            return rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1 || button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1);
          })
          .map((button) => button.textContent?.trim() || "button"),
      );
      expect(actionClipped, `action bar: ${language} at ${width}px`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `page: ${language} at ${width}px`).toBeLessThanOrEqual(width + 1);
      const stepperClipped = await page.getByTestId("wizard-stepper").evaluate((root) => Array.from(root.querySelectorAll("button"))
        .filter((button) => {
          const rect = button.getBoundingClientRect();
          return rect.right > window.innerWidth + 1 || rect.left < -1 || button.scrollWidth > button.clientWidth + 1;
        }).map((button) => button.getAttribute("aria-label")));
      expect(stepperClipped, `step menu: ${language} at ${width}px`).toEqual([]);
      if (width < 768) await page.getByTestId("live-preview-open").click();
      else if (width < 1280) await page.getByTestId("live-preview-details").locator("summary").click();
      const previewOverflow = await page.locator('[data-testid="preview-tabs"]:visible').evaluate((list) => {
        const listRect = list.getBoundingClientRect();
        return Array.from(list.querySelectorAll("[data-slot='tabs-trigger']"))
          .filter((tab) => {
            const rect = tab.getBoundingClientRect();
            return rect.left < listRect.left - 1 || rect.right > listRect.right + 1 || tab.scrollWidth > tab.clientWidth + 1 || tab.scrollHeight > tab.clientHeight + 1;
          }).map((tab) => tab.textContent?.trim());
      });
      expect(previewOverflow, `preview tabs: ${language} at ${width}px`).toEqual([]);
      if (width === 1440) {
        const tabWidth = await page.locator('[data-testid="preview-tabs"]:visible').evaluate((list) => list.getBoundingClientRect().width);
        expect(tabWidth, `${language} preview tabs should be compact`).toBeLessThan(190);
        const stepLabelSize = await page.getByTestId("wizard-stepper").locator("ol button span").last().evaluate((label) => Number.parseFloat(getComputedStyle(label.parentElement as HTMLElement).fontSize));
        expect(stepLabelSize, `${language} step menu label size`).toBeLessThanOrEqual(11);
      }
      if (width < 768) await page.keyboard.press("Escape");
      else if (width < 1280) await page.getByTestId("live-preview-details").locator("summary").click();
    }
  }
  for (const [setting, pixels] of [["small", 4], ["medium", 8], ["large", 12]] as const) {
    cornerRadius = setting;
    await page.reload();
    await page.getByRole("button", { name: /2\./ }).click();
    const corners = await page.locator("#wizard-step-heading").evaluate((heading) => {
      const root = heading.closest("section")!;
      const input = root.querySelector<HTMLElement>('[data-slot="input"]')!;
      const select = root.querySelector<HTMLElement>('[data-slot="select-trigger"]')!;
      const button = document.querySelector<HTMLElement>('[data-testid="wizard-action-bar"] [data-slot="button"]')!;
      return [input, select, button].map((control) => Number.parseFloat(getComputedStyle(control).borderTopLeftRadius));
    });
    expect(corners, `${setting} theme should reach input, select, and button`).toEqual([pixels, pixels, pixels]);
  }
});
