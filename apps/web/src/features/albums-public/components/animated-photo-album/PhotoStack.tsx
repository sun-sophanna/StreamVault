import { forwardRef, useState } from "react";
import { motion } from "motion/react";
import { ImageOff, Images, Play, Video } from "lucide-react";
import { Skeleton } from "../../../../components/ui/skeleton";
import { blurhashBackground, type AlbumLabels, type AlbumPhoto } from "./types";

const rotations = [-6, 3, -2, 5];

export const PhotoStack = forwardRef<HTMLButtonElement, {
  items: AlbumPhoto[];
  totalCount: number;
  maxStack: 3 | 4;
  albumId: string;
  labels: AlbumLabels;
  onExpand: () => void;
  reducedMotion: boolean;
}>(function PhotoStack({ items, totalCount, maxStack, albumId, labels, onExpand, reducedMotion }, ref) {
  const visible = items.slice(0, maxStack);
  const videos = items.filter((item) => item.type === "video").length;
  return (
    <motion.button
      ref={ref}
      type="button"
      aria-expanded="false"
      aria-label={`${labels.open}, ${labels.photos(totalCount - videos)}${videos ? `, ${labels.videos(videos)}` : ""}`}
      onClick={onExpand}
      whileHover={reducedMotion ? undefined : "spread"}
      whileFocus={reducedMotion ? undefined : "spread"}
      initial="rest"
      animate="rest"
      className="group relative block aspect-[4/3] w-full max-w-sm rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      {visible.map((item, index) => (
        <motion.span
          key={item.id}
          layoutId={`${albumId}-${item.id}`}
          transition={reducedMotion ? { duration: 0.05 } : { type: "spring", stiffness: 300, damping: 30 }}
          variants={{
            rest: { rotate: rotations[index], x: index * 5, y: index * -4 },
            spread: { rotate: (rotations[index] ?? 0) * 1.6, x: index * 13, y: index * -10 - 8 },
          }}
          className="absolute inset-[8%] block overflow-hidden rounded-xl border border-border bg-card bg-cover bg-center bg-no-repeat shadow-lg"
          style={{ zIndex: index + 1, backgroundImage: blurhashBackground(item.blurhash) }}
        >
          <StackImage item={item} />
          {item.type === "video" && <span className="sv-album-media-overlay absolute inset-0 grid place-items-center text-white"><Play className="size-10 rounded-full bg-black/70 p-2 shadow-lg" fill="currentColor" /></span>}
        </motion.span>
      ))}
      <span className="absolute bottom-2 right-2 z-10 flex items-center gap-2 rounded-full bg-background/90 px-3 py-1.5 text-xs font-semibold text-foreground shadow-md">
        <Images className="size-4" aria-hidden="true" />{totalCount}
        {videos > 0 && <><Video className="size-4" aria-hidden="true" />{videos}</>}
      </span>
    </motion.button>
  );
});

function StackImage({ item }: { item: AlbumPhoto }) {
  const [failed, setFailed] = useState(false);
  if (failed || !(item.thumbSrc || item.src)) return <span data-testid="broken-image" className="grid size-full place-items-center bg-muted text-muted-foreground"><ImageOff className="size-8" /></span>;
  return <>
    <Skeleton className="absolute inset-0 rounded-none" />
    <img src={item.thumbSrc || item.src} alt="" loading="lazy" onError={() => setFailed(true)} className="relative size-full object-cover" />
  </>;
}
