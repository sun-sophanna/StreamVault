import { useEffect, useRef, useState } from "react";
import { MediaPlayer, MediaProvider } from "@vidstack/react";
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
import type { PublicAlbumItem } from "./albumsApi";

export function AlbumLightbox({
  items,
  initial,
  title,
  close,
}: {
  items: PublicAlbumItem[];
  initial: number;
  title: string;
  close: () => void;
}) {
  const { t } = useTranslation("albums");
  const [index, setIndex] = useState(initial);
  const [zoom, setZoom] = useState(1);
  const touch = useRef<{ x: number; distance: number } | null>(null);
  const item = items[index];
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
    const next = items[index + 1];
    if (next?.kind === "image") {
      const preload = new Image();
      preload.src = streamUrl(next.previewUrl);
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
        className="!fixed !inset-0 !h-dvh !w-screen !max-w-none !translate-x-0 !translate-y-0 !rounded-none border-0 bg-black/95 p-3 text-white"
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
            if (Math.abs(delta) > 60)
              setIndex((old) =>
                Math.min(
                  items.length - 1,
                  Math.max(0, old + (delta < 0 ? 1 : -1)),
                ),
              );
            touch.current = null;
          }}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("previous")}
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
                className="max-h-[80dvh] w-full max-w-full"
              >
                <MediaProvider />
                <DefaultVideoLayout icons={defaultLayoutIcons} />
              </MediaPlayer>
            ) : item ? (
              <img
                src={streamUrl(item.previewUrl)}
                alt={item.caption || title}
                style={{ transform: `scale(${zoom})` }}
                className="max-h-[78dvh] max-w-full touch-pan-y object-contain transition-transform"
              />
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("next")}
            disabled={index === items.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <p className="text-center text-sm leading-[1.6]">
          {item?.caption || title}
        </p>
      </DialogContent>
    </Dialog>
  );
}
