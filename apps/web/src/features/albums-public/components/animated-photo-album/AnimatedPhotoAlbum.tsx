import { useEffect, useRef, useState } from "react";
import { LayoutGroup, MotionConfig, useReducedMotion } from "motion/react";
import { ChevronsDownUp, ImageOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../../components/ui/button";
import { Skeleton } from "../../../../components/ui/skeleton";
import { PhotoStack } from "./PhotoStack";
import { AnimatedMasonry } from "./AnimatedMasonry";
import { PhotoPreviewDialog } from "./PhotoPreviewDialog";
import type { AlbumLabels, AnimatedPhotoAlbumProps } from "./types";

function AlbumContent({ items, albumId, title = "", totalCount, expanded, onExpandedChange, defaultExpanded = false, maxStack = 4, columns = { base: 2, md: 3, lg: 4 }, spacing = 6, isLoading = false, hasMore = false, onLoadMore, className, labels: overrides }: AnimatedPhotoAlbumProps) {
  const { t } = useTranslation("albums");
  const labels: AlbumLabels = {
    open: t("animated.open"), collapse: t("animated.collapse"),
    photos: (count) => t("animated.photos", { count }), videos: (count) => t("animated.videos", { count }),
    previous: t("animated.previous"), next: t("animated.next"), close: t("animated.close"),
    failed: t("animated.failed"), loading: t("animated.loading"), retry: t("animated.retry"), empty: t("animated.empty"), ...overrides,
  };
  const reducedMotion = Boolean(useReducedMotion());
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);
  const isExpanded = expanded ?? internalExpanded;
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const stackRef = useRef<HTMLButtonElement>(null);
  const tileRefs = useRef(new Map<number, HTMLButtonElement>());
  const previouslyExpanded = useRef(isExpanded);
  const [heldHeight, setHeldHeight] = useState<number | undefined>();
  const containerRef = useRef<HTMLDivElement>(null);
  const holdTimer = useRef<number | undefined>(undefined);
  const count = totalCount ?? items.length;
  const changeExpanded = (next: boolean) => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    setHeldHeight(containerRef.current?.getBoundingClientRect().height);
    holdTimer.current = window.setTimeout(() => setHeldHeight(undefined), reducedMotion ? 30 : 420);
    if (expanded === undefined) setInternalExpanded(next);
    onExpandedChange?.(next);
  };
  useEffect(() => () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); }, []);
  useEffect(() => {
    if (previouslyExpanded.current === isExpanded) return;
    previouslyExpanded.current = isExpanded;
    const frame = requestAnimationFrame(() => {
      if (isExpanded) tileRefs.current.get(0)?.focus();
      else stackRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isExpanded]);
  useEffect(() => {
    if (!isExpanded || previewIndex !== null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); changeExpanded(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const closePreview = () => {
    const restore = previewIndex;
    setPreviewIndex(null);
    requestAnimationFrame(() => { if (restore !== null) tileRefs.current.get(restore)?.focus(); });
  };
  const register = (index: number, node: HTMLButtonElement | null) => {
    if (node) tileRefs.current.set(index, node); else tileRefs.current.delete(index);
  };
  return <div ref={containerRef} className={className} style={{ minHeight: heldHeight }}>
    <LayoutGroup id={`album-${albumId}`}>
      {isLoading && items.length === 0 ? <Skeleton className={isExpanded ? "h-64 w-full rounded-xl" : "aspect-[4/3] w-full max-w-sm rounded-xl"} /> : items.length === 0 ? <div className="grid min-h-40 place-items-center gap-2 rounded-xl border border-border bg-card p-5 text-center text-muted-foreground"><ImageOff className="size-8" /><p>{labels.empty}</p></div> : items.length === 1 && !isExpanded ? <SinglePhoto item={items[0]!} onOpen={() => setPreviewIndex(0)} /> : isExpanded ? <>
        <div className="mb-3 flex justify-end"><Button type="button" variant="ghost" size="icon" onClick={() => changeExpanded(false)} aria-label={labels.collapse}><ChevronsDownUp className="size-5" /></Button></div>
        <AnimatedMasonry items={items} albumId={albumId} maxStack={maxStack} columns={columns} spacing={spacing} reducedMotion={reducedMotion} onOpen={setPreviewIndex} register={register} hasMore={hasMore} onLoadMore={onLoadMore} />
      </> : <PhotoStack ref={stackRef} items={items} totalCount={count} maxStack={maxStack} albumId={albumId} labels={labels} onExpand={() => changeExpanded(true)} reducedMotion={reducedMotion} />}
    </LayoutGroup>
    {previewIndex !== null && <PhotoPreviewDialog items={items} index={previewIndex} onIndexChange={setPreviewIndex} onClose={closePreview} title={title} labels={labels} />}
  </div>;
}

export function AnimatedPhotoAlbum(props: AnimatedPhotoAlbumProps) {
  return <MotionConfig reducedMotion="user"><AlbumContent {...props} /></MotionConfig>;
}

function SinglePhoto({ item, onOpen }: { item: AnimatedPhotoAlbumProps["items"][number]; onOpen: () => void }) {
  const [failed, setFailed] = useState(false);
  return <Button type="button" variant="outline" aria-label={item.alt} onClick={onOpen} className="relative aspect-[4/3] h-auto w-full max-w-sm overflow-hidden p-0">
    {failed ? <ImageOff className="size-8 text-muted-foreground" /> : <img src={item.thumbSrc || item.src} alt={item.alt} onError={() => setFailed(true)} className="size-full object-cover" />}
  </Button>;
}
