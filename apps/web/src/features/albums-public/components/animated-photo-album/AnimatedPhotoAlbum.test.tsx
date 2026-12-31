import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import translations from "../../../../locales/en/albums.json";
import { AnimatedPhotoAlbum } from "./AnimatedPhotoAlbum";
import type { AlbumPhoto } from "./types";

const i18n = createInstance();
beforeAll(async () => {
  await i18n.init({ lng: "en", resources: { en: { albums: translations } }, ns: ["albums"], defaultNS: "albums", interpolation: { escapeValue: false } });
});
const photos = (count: number): AlbumPhoto[] => Array.from({ length: count }, (_, index) => ({
  id: `photo-${index + 1}`, src: `/photo-${index + 1}.webp`, thumbSrc: `/thumb-${index + 1}.webp`,
  previewSrc: `/preview-${index + 1}.webp`, width: 800, height: index % 2 ? 1000 : 600, alt: `Photo ${index + 1}`,
}));
function show(items: AlbumPhoto[], props: Partial<React.ComponentProps<typeof AnimatedPhotoAlbum>> = {}) {
  return render(<I18nextProvider i18n={i18n}><AnimatedPhotoAlbum albumId="test" items={items} {...props} /></I18nextProvider>);
}

describe("AnimatedPhotoAlbum", () => {
  it("renders a stack with the total count, expands, and collapses", async () => {
    const user = userEvent.setup();
    show(photos(5), { totalCount: 27 });
    const stack = screen.getByRole("button", { name: /Open album, 27 photos/ });
    expect(stack.getAttribute("aria-expanded")).toBe("false");
    await user.click(stack);
    expect(screen.getByRole("button", { name: "Collapse album" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Collapse album" }));
    expect(screen.getByRole("button", { name: /Open album, 27 photos/ })).toBeTruthy();
  });

  it("opens the preview and navigates with arrow keys and Escape", async () => {
    const user = userEvent.setup();
    show(photos(2));
    await user.click(screen.getByRole("button", { name: /Open album/ }));
    await user.click(screen.getByRole("button", { name: "Photo 1" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("1 / 2")).toBeTruthy();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(within(dialog).getByText("2 / 2")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("button", { name: /Open album/ })).toBeTruthy();
  });

  it("shows an empty state and a framed single photo", async () => {
    const view = show([]);
    expect(screen.getByText("No photos yet")).toBeTruthy();
    view.rerender(<I18nextProvider i18n={i18n}><AnimatedPhotoAlbum albumId="single" items={photos(1)} /></I18nextProvider>);
    expect(screen.queryByRole("button", { name: /Open album/ })).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Photo 1" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("shows a fallback for a broken image and keeps it clickable", async () => {
    const user = userEvent.setup();
    const view = show(photos(2));
    fireEvent.error(view.container.querySelector("img")!);
    expect(screen.getByTestId("broken-image")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Open album/ }));
    await user.click(screen.getByRole("button", { name: "Photo 1" }));
    fireEvent.error(within(screen.getByRole("dialog")).getByAltText("Photo 1"));
    expect(screen.getByText("Image failed to load")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(within(screen.getByRole("dialog")).getByAltText("Photo 1")).toBeTruthy();
  });

  it("honors reduced motion while expanding a long album", async () => {
    vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion"), media: query, onchange: null,
      addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
    }));
    show(photos(40));
    await userEvent.setup().click(screen.getByRole("button", { name: /Open album/ }));
    expect(screen.getByRole("button", { name: "Collapse album" })).toBeTruthy();
  });

  it("uses a 4:3 tile when one image dimension is missing", () => {
    show([{ ...photos(1)[0]!, width: 0, height: 1000 }], { defaultExpanded: true });
    const tile = screen.getByRole("button", { name: "Photo 1" });
    const width = Number.parseFloat(tile.style.width);
    const height = Number.parseFloat(tile.style.height);
    expect(width / height).toBeCloseTo(4 / 3, 1);
  });
});
