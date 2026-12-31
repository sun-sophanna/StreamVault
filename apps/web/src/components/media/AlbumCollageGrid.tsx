import type { CSSProperties, ReactNode } from "react";
import { albumLayout } from "../../features/catalog/timelineLayout";

export function AlbumCollageGrid<Item>({
  items,
  totalCount = items.length,
  showAll = false,
  aspectRatio,
  getKey,
  getTileStyle,
  renderTile,
  fallback,
  className = "",
}: {
  items: Item[];
  totalCount?: number;
  showAll?: boolean;
  aspectRatio?: number;
  getKey: (item: Item) => string;
  getTileStyle?: (item: Item) => CSSProperties | undefined;
  renderTile: (item: Item, index: number, hiddenCount: number) => ReactNode;
  fallback?: ReactNode;
  className?: string;
}) {
  const layout = albumLayout(totalCount);
  const visible = showAll ? items : items.slice(0, layout.visible);
  const extended = showAll && visible.length > 5;
  const grid = extended
    ? "grid-cols-6 auto-rows-[6rem] sm:auto-rows-[7rem]"
    : {
        single: "grid-cols-1 aspect-video",
        pair: "grid-cols-2 aspect-video",
        triple: "grid-cols-3 grid-rows-2 aspect-[16/10]",
        quad: "grid-cols-2 grid-rows-2 aspect-[16/10]",
        mosaic: "grid-cols-6 grid-rows-2 aspect-[16/10]",
      }[layout.kind];

  return (
    <div
      className={`grid gap-[3px] overflow-hidden rounded-2xl bg-muted ${grid} ${className}`}
      style={aspectRatio ? { aspectRatio } : undefined}
    >
      {visible.map((item, index) => (
        <div
          key={getKey(item)}
          className={`relative min-w-0 overflow-hidden bg-muted bg-cover ${
            layout.kind === "triple" && index === 0
              ? "col-span-2 row-span-2"
              : layout.kind === "mosaic"
                ? index < 2
                  ? "col-span-3"
                  : "col-span-2"
                : ""
          }`}
          style={getTileStyle?.(item)}
        >
          {renderTile(item, index, showAll ? 0 : layout.hidden)}
        </div>
      ))}
      {!visible.length && fallback}
    </div>
  );
}
