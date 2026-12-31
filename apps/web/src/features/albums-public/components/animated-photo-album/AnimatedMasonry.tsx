import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { MasonryPhotoAlbum } from "react-photo-album";
import "react-photo-album/masonry.css";
import { ImageOff, Play } from "lucide-react";
import { blurhashBackground, type AlbumPhoto } from "./types";

function MasonryTile({ item, index, width, height, albumId, maxStack, reducedMotion, onOpen, register }: {
  item: AlbumPhoto; index: number; width: number; height: number; albumId: string;
  maxStack: number; reducedMotion: boolean; onOpen: (index: number) => void;
  register: (index: number, node: HTMLButtonElement | null) => void;
}) {
  const [failed, setFailed] = useState(false);
  const shared = index < maxStack;
  return <motion.button
    ref={(node) => register(index, node)}
    type="button"
    layoutId={shared ? `${albumId}-${item.id}` : undefined}
    initial={!shared && !reducedMotion && index < 24 ? { opacity: 0, scale: 0.97, y: 8 } : false}
    animate={{ opacity: 1, scale: 1, y: 0 }}
    transition={shared ? (reducedMotion ? { duration: 0.05 } : { type: "spring", stiffness: 300, damping: 30 }) : { duration: reducedMotion ? 0.05 : 0.18, delay: reducedMotion ? 0 : Math.min(index * 0.02, 0.48) }}
    onClick={() => onOpen(index)}
    aria-label={item.alt || `${index + 1}`}
    className="group relative block overflow-hidden rounded-xl border border-border bg-card bg-cover bg-center bg-no-repeat text-left shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
    style={{ width, height, backgroundImage: blurhashBackground(item.blurhash) }}
  >
    {failed || !item.src ? <span className="grid size-full place-items-center bg-muted text-muted-foreground"><ImageOff className="size-8" /></span> :
      <img src={item.src} srcSet={item.thumbSrc ? `${item.thumbSrc} 320w, ${item.src} 720w` : undefined} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" alt={item.alt} loading="lazy" onError={() => setFailed(true)} className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.02]" />}
    {item.type === "video" && <span className="sv-album-media-overlay pointer-events-none absolute inset-0 grid place-items-center text-white"><Play className="size-10 rounded-full bg-black/70 p-2 shadow-lg" fill="currentColor" /></span>}
    {item.type === "video" && item.durationSec && <span className="sv-album-media-overlay absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs text-white">{Math.floor(item.durationSec / 60)}:{String(Math.floor(item.durationSec % 60)).padStart(2, "0")}</span>}
  </motion.button>;
}

export function AnimatedMasonry({ items, albumId, maxStack, columns, spacing, reducedMotion, onOpen, register, hasMore, onLoadMore }: {
  items: AlbumPhoto[]; albumId: string; maxStack: number; columns: { base: number; md: number; lg: number };
  spacing: number; reducedMotion: boolean; onOpen: (index: number) => void;
  register: (index: number, node: HTMLButtonElement | null) => void;
  hasMore: boolean; onLoadMore?: () => void;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hasMore || !onLoadMore || !sentinel.current) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) onLoadMore(); }, { rootMargin: "400px" });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [hasMore, onLoadMore]);
  return <>
    <MasonryPhotoAlbum
      defaultContainerWidth={typeof window === "undefined" ? 800 : window.innerWidth}
      photos={items.map((item) => ({ src: item.src, width: item.width > 0 && item.height > 0 ? item.width : 4, height: item.width > 0 && item.height > 0 ? item.height : 3, alt: item.alt, key: item.id }))}
      columns={(width) => width < 640 ? columns.base : width < 1024 ? columns.md : columns.lg}
      spacing={spacing}
      render={{ photo: (_props, { index, width, height }) => <MasonryTile key={items[index]?.id} item={items[index]!} index={index} width={width} height={height} albumId={albumId} maxStack={maxStack} reducedMotion={reducedMotion} onOpen={onOpen} register={register} /> }}
    />
    {hasMore && <div ref={sentinel} className="h-px" aria-hidden="true" />}
  </>;
}
