import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { MediaPlayer, MediaProvider, Poster } from "@vidstack/react";
import { DefaultVideoLayout, defaultLayoutIcons } from "@vidstack/react/player/layouts/default";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import { ChevronLeft, ChevronRight, ImageOff, Loader2, X } from "lucide-react";
import { Button } from "../../../../components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "../../../../components/ui/dialog";
import type { AlbumLabels, AlbumPhoto } from "./types";

export function PhotoPreviewDialog({ items, index, onIndexChange, onClose, title, labels }: {
  items: AlbumPhoto[]; index: number; onIndexChange: (index: number) => void;
  onClose: () => void; title: string; labels: AlbumLabels;
}) {
  const item = items[index];
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => { setLoading(true); setFailed(false); }, [index, retry]);
  useEffect(() => {
    for (const neighbor of [items[index - 1], items[index + 1]]) {
      if (neighbor && neighbor.type !== "video") {
        const image = new Image();
        image.src = neighbor.previewSrc || neighbor.src;
      }
    }
  }, [index, items]);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") { event.preventDefault(); onIndexChange(Math.min(index + 1, items.length - 1)); }
      if (event.key === "ArrowLeft") { event.preventDefault(); onIndexChange(Math.max(index - 1, 0)); }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [index, items.length, onIndexChange]);
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent showCloseButton={false} className="!fixed !inset-0 z-[100] !flex !h-dvh !w-screen !max-w-none !translate-x-0 !translate-y-0 !flex-col !rounded-none border-0 bg-black/95 p-3 text-white sm:!inset-6 sm:!h-auto sm:!w-auto sm:!rounded-xl">
      <DialogTitle className="sr-only">{title}</DialogTitle>
      <div className="flex shrink-0 items-center justify-between gap-3">
        <span className="rounded-full bg-white/10 px-3 py-1 text-sm">{index + 1} / {items.length}</span>
        <Button type="button" variant="ghost" size="icon" aria-label={labels.close} className="text-white hover:text-white" onClick={onClose}><X /></Button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="icon" aria-label={labels.previous} disabled={index === 0} className="hidden shrink-0 text-white hover:text-white sm:inline-flex" onClick={() => onIndexChange(index - 1)}><ChevronLeft /></Button>
        <motion.div drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.2} onDragEnd={(_, info) => {
          if (info.offset.x < -60) onIndexChange(Math.min(index + 1, items.length - 1));
          if (info.offset.x > 60) onIndexChange(Math.max(index - 1, 0));
        }} className="grid min-h-0 min-w-0 flex-1 touch-pan-y place-items-center">
          {item?.type === "video" ? <MediaPlayer key={item.id} title={title} src={item.videoSrc} playsInline muted preload="none" className="relative mx-auto max-h-[75dvh] max-w-full overflow-hidden rounded-xl bg-black" style={{ aspectRatio: item.width && item.height ? `${item.width}/${item.height}` : "16/9" }}>
            <MediaProvider><Poster src={item.previewSrc || item.thumbSrc || item.src} alt={item.alt} className="vds-poster object-contain" /></MediaProvider>
            <DefaultVideoLayout icons={defaultLayoutIcons} colorScheme="dark" />
          </MediaPlayer> : item ? failed ? <div role="alert" className="grid place-items-center gap-3 text-center"><ImageOff className="size-10" /><p>{labels.failed}</p><Button type="button" variant="outline" onClick={() => setRetry((value) => value + 1)}>{labels.retry}</Button></div> : <div className="relative grid min-h-0 place-items-center">
            {loading && <Loader2 className="absolute size-8 animate-spin" aria-label={labels.loading} />}
            <img key={`${item.id}-${retry}`} src={item.previewSrc || item.src} alt={item.alt} onLoad={() => setLoading(false)} onError={() => { setLoading(false); setFailed(true); }} className="max-h-[75dvh] max-w-full object-contain" />
          </div> : null}
        </motion.div>
        <Button type="button" variant="ghost" size="icon" aria-label={labels.next} disabled={index >= items.length - 1} className="hidden shrink-0 text-white hover:text-white sm:inline-flex" onClick={() => onIndexChange(index + 1)}><ChevronRight /></Button>
      </div>
      {item && <p className="shrink-0 text-center text-sm leading-[1.6]">{item.alt}</p>}
      <div className="flex justify-between sm:hidden"><Button type="button" variant="ghost" aria-label={labels.previous} disabled={index === 0} onClick={() => onIndexChange(index - 1)}><ChevronLeft />{labels.previous}</Button><Button type="button" variant="ghost" aria-label={labels.next} disabled={index >= items.length - 1} onClick={() => onIndexChange(index + 1)}>{labels.next}<ChevronRight /></Button></div>
    </DialogContent>
  </Dialog>;
}
