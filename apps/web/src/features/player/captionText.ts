export function toWebVtt(input: string): string {
  const normalized = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (/^WEBVTT(?:\s|$)/.test(normalized)) return `${normalized}\n`;
  const converted = normalized.replace(
    /((?:\d{2}:)?\d{2}:\d{2}),(\d{3})\s+-->\s+((?:\d{2}:)?\d{2}:\d{2}),(\d{3})/g,
    (_match, start, startMs, end, endMs) => `${start}.${startMs} --> ${end}.${endMs}`,
  );
  if (!/\d{2}:\d{2}:\d{2}\.\d{3}\s+-->/.test(converted)) throw new Error("Invalid subtitle timing");
  return `WEBVTT\n\n${converted}\n`;
}

function shiftTimestamp(value: string, delaySeconds: number): string {
  const [hours, minutes, rest] = value.split(":");
  const [seconds, millis] = (rest ?? "0.000").split(".");
  const total = Math.max(0, (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000 + Number(millis) + Math.round(delaySeconds * 1000));
  const h = Math.floor(total / 3_600_000).toString().padStart(2, "0");
  const m = Math.floor((total % 3_600_000) / 60_000).toString().padStart(2, "0");
  const s = Math.floor((total % 60_000) / 1000).toString().padStart(2, "0");
  const ms = (total % 1000).toString().padStart(3, "0");
  return `${h}:${m}:${s}.${ms}`;
}

export function shiftWebVtt(input: string, delaySeconds: number): string {
  if (!delaySeconds) return input;
  return input.replace(/(\d{2}:\d{2}:\d{2}\.\d{3})\s+-->\s+(\d{2}:\d{2}:\d{2}\.\d{3})/g,
    (_match, start: string, end: string) => `${shiftTimestamp(start, delaySeconds)} --> ${shiftTimestamp(end, delaySeconds)}`);
}
