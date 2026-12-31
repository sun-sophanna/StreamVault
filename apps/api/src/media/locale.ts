import { UserLocale } from "@streamvault/shared";

export function resolveLocale(lang?: UserLocale, header?: string): UserLocale {
  if (lang) return lang;
  const preferences = (header ?? "")
    .split(",")
    .map((part) => {
      const [tag, quality] = part.trim().toLowerCase().split(/;\s*q=/);
      const q = quality === undefined ? 1 : Number(quality);
      return { tag, q: Number.isFinite(q) && q >= 0 && q <= 1 ? q : 0 };
    })
    .sort((a, b) => b.q - a.q);
  const preferred = preferences.find(
    (item) =>
      item.q > 0 && (item.tag?.startsWith("km") || item.tag?.startsWith("en")),
  );
  return preferred?.tag?.startsWith("km")
    ? UserLocale.Khmer
    : UserLocale.English;
}
