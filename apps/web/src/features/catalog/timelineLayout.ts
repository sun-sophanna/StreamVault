export type AlbumLayout = "single" | "pair" | "triple" | "quad" | "mosaic";

export function albumLayout(count: number): { kind: AlbumLayout; visible: number; hidden: number } {
  if (count <= 1) return { kind: "single", visible: Math.max(0, count), hidden: 0 };
  if (count === 2) return { kind: "pair", visible: 2, hidden: 0 };
  if (count === 3) return { kind: "triple", visible: 3, hidden: 0 };
  if (count === 4) return { kind: "quad", visible: 4, hidden: 0 };
  return { kind: "mosaic", visible: 5, hidden: Math.max(0, count - 5) };
}
