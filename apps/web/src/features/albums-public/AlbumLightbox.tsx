import { useEffect, useRef, useState } from "react";
import { MediaPlayer, MediaProvider, Poster } from "@vidstack/react";
import {
  DefaultVideoLayout,
  defaultLayoutIcons,
} from "@vidstack/react/player/layouts/default";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import { ChevronLeft, ChevronRight, Link2, X } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../../components/ui/dialog";
import { streamUrl } from "../catalog/catalogUtils";
import type { PublicAlbumItem } from "../albums/albumsApi";

export function AlbumLightbox({
  items,
  initial,
  title,
  close,
  hasMore = false,
  loadMore,
}: {
  items: PublicAlbumItem[];
  initial: number;
  title: string;
  close: () => void;
  hasMore?: boolean;
  loadMore?: () => void;
}) {
  const { t } = useTranslation("albums");
  const [index, setIndex] = useState(initial);
  const [zoom, setZoom] = useState(1);
  const touch = useRef<{ x: number; distance: number } | null>(null);
  const lastTap = useRef(0);
  const item = items[index];
  useEffect(() => {
    if (hasMore && index >= items.length - 3) loadMore?.();
  }, [hasMore, index, items.length, loadMore]);
  useEffect(() => {
    setZoom(1);
  }, [index]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight")
        setIndex((old) => Math.min(items.length - 1, old + 1));
      if (event.key === "ArrowLeft") setIndex((old) => Math.max(0, old - 1));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [items.length]);
  useEffect(() => {
    for (const neighbor of [items[index - 1], items[index + 1]]) {
      if (neighbor?.kind !== "image") continue;
      const preload = new Image();
      preload.src = streamUrl(neighbor.largeUrl ?? neighbor.previewUrl);
    }
  }, [index, items]);
  const distance = (a: React.Touch, b: React.Touch) =>
    Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="sv-public-lightbox !fixed !inset-0 !flex !h-dvh !w-screen !max-w-none !translate-x-0 !translate-y-0 !flex-col !rounded-none border-0 bg-black/95 p-3 text-white"
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <div className="absolute left-3 right-3 top-3 z-10 flex items-center justify-between">
          <span className="rounded-full bg-black/65 px-3 py-1.5 text-sm">
            {index + 1} / {items.length}
          </span>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:text-white"
              aria-label={t("copyLink")}
              onClick={() =>
                void navigator.clipboard
                  .writeText(window.location.href)
                  .then(() => toast.success(t("linkCopied")))
              }
            >
              <Link2 />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:text-white"
              aria-label={t("close")}
              onClick={close}
            >
              <X />
            </Button>
          </div>
        </div>
        <div
          className="flex min-h-0 flex-1 items-center gap-1 pt-12"
          onTouchStart={(event) => {
            if (event.touches.length === 2)
              touch.current = {
                x: event.touches[0]!.clientX,
                distance: distance(event.touches[0]!, event.touches[1]!),
              };
            else touch.current = { x: event.touches[0]!.clientX, distance: 0 };
          }}
          onTouchMove={(event) => {
            if (event.touches.length === 2 && touch.current?.distance)
              setZoom(
                Math.min(
                  3,
                  Math.max(
                    1,
                    distance(event.touches[0]!, event.touches[1]!) /
                      touch.current.distance,
                  ),
                ),
              );
          }}
          onTouchEnd={(event) => {
            if (
              !touch.current ||
              touch.current.distance ||
              !event.changedTouches.length
            )
              return;
            const delta = event.changedTouches[0]!.clientX - touch.current.x;
            if (Math.abs(delta) > 60 && zoom === 1)
              setIndex((old) =>
                Math.min(
                  items.length - 1,
                  Math.max(0, old + (delta < 0 ? 1 : -1)),
                ),
              );
            else if (Math.abs(delta) < 12 && item?.kind === "image") {
              const now = Date.now();
              if (now - lastTap.current < 300)
                setZoom((old) => (old > 1 ? 1 : 2));
              lastTap.current = now;
            }
            touch.current = null;
          }}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("previous")}
            className="hidden text-white hover:text-white sm:inline-flex"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            <ChevronLeft />
          </Button>
          <div className="grid min-h-0 min-w-0 flex-1 place-items-center">
            {item?.kind === "video" ? (
              <MediaPlayer
                key={item.id}
                title={title}
                src={streamUrl(item.previewUrl)}
                playsInline
                muted
                preload="none"
                className="sv-album-lightbox-player relative mx-auto max-h-[72dvh] max-w-full overflow-hidden rounded-xl bg-black"
                style={{
                  aspectRatio: item.width && item.height ? `${item.width}/${item.height}` : "16/9",
                  width: `min(100%, ${72 * (item.width && item.height ? item.width / item.height : 16 / 9)}dvh)`,
                }}
              >
                <MediaProvider>
                  {item.thumbnailUrl && (
                    <Poster src={streamUrl(item.thumbnailUrl)} alt={item.caption || title} className="vds-poster object-contain" />
                  )}
                </MediaProvider>
                <DefaultVideoLayout icons={defaultLayoutIcons} colorScheme="dark" />
              </MediaPlayer>
            ) : item ? (
              <img
                src={streamUrl(
                  zoom > 1
                    ? (item.originalUrl ?? item.largeUrl ?? item.previewUrl)
                    : (item.largeUrl ?? item.previewUrl),
                )}
                alt={item.caption || title}
                style={{ transform: `scale(${zoom})` }}
                onDoubleClick={() => setZoom((old) => (old > 1 ? 1 : 2))}
                className="max-h-[72dvh] max-w-full touch-pan-y cursor-zoom-in object-contain transition-transform"
              />
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("next")}
            className="hidden text-white hover:text-white sm:inline-flex"
            disabled={index === items.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <p className="text-center text-sm leading-[1.6]">
          {item?.caption || title}
        </p>
        {items.length > 1 && (
          <div
            className="hidden max-w-full justify-center gap-1 overflow-x-auto pb-1 sm:flex"
            role="group"
            aria-label={t("thumbnails")}
          >
            {items.map((thumb, thumbIndex) => (
              <button
                key={thumb.id}
                type="button"
                aria-label={`${t("preview")} ${thumbIndex + 1}`}
                aria-current={thumbIndex === index ? "true" : undefined}
                onClick={() => setIndex(thumbIndex)}
                className={`h-14 w-12 shrink-0 overflow-hidden rounded-md border-2 ${thumbIndex === index ? "border-primary" : "border-transparent opacity-60 hover:opacity-100"}`}
              >
                <img
                  src={
                    thumb.thumbnailUrl
                      ? streamUrl(thumb.thumbnailUrl)
                      : undefined
                  }
                  alt=""
                  loading="lazy"
                  className="size-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
