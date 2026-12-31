import { useTranslation } from "react-i18next";
import { AnimatedPhotoAlbum } from "./AnimatedPhotoAlbum";
import type { AlbumPhoto } from "./types";

const colors = ["#6d4aff", "#2563eb", "#0891b2", "#d946ef", "#f97316"];
function picture(index: number) {
  const color = colors[index % colors.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="${color}"/><circle cx="400" cy="300" r="150" fill="#ffffff33"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
function makeItems(count: number, label: (index: number) => string): AlbumPhoto[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `demo-${index}`,
    src: index === 3 ? "/missing-demo-image.webp" : picture(index),
    thumbSrc: index === 3 ? "/missing-demo-image.webp" : picture(index),
    previewSrc: index === 3 ? "/missing-demo-image.webp" : picture(index),
    width: index % 3 === 0 ? 4 : 3,
    height: index % 3 === 0 ? 3 : 4,
    alt: label(index + 1),
    type: index === 4 ? "video" : "image",
    durationSec: index === 4 ? 32 : undefined,
  }));
}

export function AlbumDemoPage() {
  const { t } = useTranslation("albums");
  return <main className="mx-auto max-w-5xl space-y-10 px-4 py-8">
    <h1 className="text-3xl font-bold">{t("animated.demo")}</h1>
    {[0, 1, 2, 5, 40].map((count) => <section key={count} className="space-y-3">
      <h2 className="text-xl font-semibold">{t("animated.demoCount", { count })}</h2>
      <AnimatedPhotoAlbum albumId={`demo-${count}`} items={makeItems(count, (index) => t("animated.demoItem", { count: index }))} title={t("animated.demo")} />
    </section>)}
  </main>;
}
