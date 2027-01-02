import type { LocalizedText } from "@streamvault/shared";

export function trimTelegramText(value: string, limit: number): string {
  const text = value.trim();
  if (text.length <= limit) return text;
  const slice = text.slice(0, limit + 1);
  const boundary = slice.search(/\s+\S*$/u);
  return (boundary > Math.floor(limit / 2) ? slice.slice(0, boundary) : slice.slice(0, limit)).trimEnd();
}

export function telegramName(value: LocalizedText): string {
  return trimTelegramText([value.en.trim(), value.km.trim()].filter(Boolean).join(" - "), 128);
}

export function telegramAbout(value: LocalizedText, languages: "both" | "en" | "km"): string {
  const text = languages === "en" ? value.en : languages === "km" ? value.km : [value.en, value.km].filter(Boolean).join("\n");
  return trimTelegramText(text, 255);
}

export function telegramCaption(sections: Array<{ label: string; value: LocalizedText }>,
  languages: "both" | "en" | "km", limit: number, footer: string[] = []): string {
  const footerText = trimTelegramText(footer.filter(Boolean).join("\n"), Math.floor(limit / 3));
  const bodyLimit = limit - footerText.length - (footerText ? 2 : 0);
  const lines: string[] = [];
  for (const section of sections) {
    for (const lang of ["en", "km"] as const) {
      if (languages !== "both" && languages !== lang) continue;
      const value = section.value[lang]?.trim();
      if (!value) continue;
      const label = `**${section.label} (${lang.toUpperCase()})**\n`;
      const used = lines.join("\n\n").length + (lines.length ? 2 : 0);
      const available = bodyLimit - used - label.length;
      if (available > 0) lines.push(label + trimTelegramText(value, available));
    }
  }
  return [lines.join("\n\n"), footerText].filter(Boolean).join("\n\n");
}
