export interface AlbumPhoto {
  id: string;
  src: string;
  thumbSrc?: string;
  previewSrc?: string;
  width: number;
  height: number;
  alt: string;
  blurhash?: string;
  type?: "image" | "video";
  durationSec?: number;
  videoSrc?: string;
}

export interface AlbumLabels {
  open: string;
  collapse: string;
  photos: (count: number) => string;
  videos: (count: number) => string;
  previous: string;
  next: string;
  close: string;
  failed: string;
  loading: string;
  retry: string;
  empty: string;
}

export interface AnimatedPhotoAlbumProps {
  items: AlbumPhoto[];
  albumId: string;
  title?: string;
  totalCount?: number;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  defaultExpanded?: boolean;
  maxStack?: 3 | 4;
  columns?: { base: number; md: number; lg: number };
  spacing?: number;
  isLoading?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  className?: string;
  labels?: Partial<AlbumLabels>;
}
import { decode } from "blurhash";

const blurCache = new Map<string, string>();
export function blurhashBackground(hash?: string): string | undefined {
  if (!hash || typeof document === "undefined") return undefined;
  const cached = blurCache.get(hash);
  if (cached) return `url(${cached})`;
  try {
    const pixels = decode(hash, 24, 24);
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 24;
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels), 24, 24), 0, 0);
    const url = canvas.toDataURL();
    blurCache.set(hash, url);
    return `url(${url})`;
  } catch { return undefined; }
}

