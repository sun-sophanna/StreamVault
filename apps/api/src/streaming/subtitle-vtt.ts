/** Convert UTF-8 SRT captions into WebVTT without changing subtitle text. */
export function subtitleToVtt(input: string): string {
  const normalized = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (/^WEBVTT(?:\s|$)/.test(normalized)) return `${normalized}\n`;
  const converted = normalized.replace(
    /((?:\d{2}:)?\d{2}:\d{2}),(\d{3})\s+-->\s+((?:\d{2}:)?\d{2}:\d{2}),(\d{3})/g,
    (_match, start, startMs, end, endMs) => `${start}.${startMs} --> ${end}.${endMs}`,
  );
  if (!/\d{2}:\d{2}:\d{2}\.\d{3}\s+-->/.test(converted))
    throw new Error("Invalid subtitle timing");
  return `WEBVTT\n\n${converted}\n`;
}
