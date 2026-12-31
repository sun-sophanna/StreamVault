import type { FileVideoMetadata } from "../files/file.entity";

export interface ProbeResult {
  format?: { duration?: string; bit_rate?: string; format_name?: string; tags?: Record<string, string> };
  streams?: Array<{
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
    tags?: Record<string, string>;
  }>;
}

export function needsVideoProbe(metadata: FileVideoMetadata): boolean {
  return !metadata.probedAt && (!metadata.durationSec || !metadata.width || !metadata.height || !metadata.videoCodec || !metadata.bitrate);
}

export function mapProbeMetadata(probe: ProbeResult, existing: FileVideoMetadata = {}): FileVideoMetadata {
  const video = probe.streams?.find((stream) => stream.codec_type === "video");
  const audio = probe.streams?.find((stream) => stream.codec_type === "audio");
  const numeric = (value: string | undefined): number | undefined => {
    const parsed = Number(value);
    return value && Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
  };
  const tags = probe.format?.tags ?? {};
  const formatTags = Object.fromEntries(Object.entries(tags).filter(([key, value]) =>
    /^(title|date|year|creation_time|encoding_date)$/i.test(key) && typeof value === "string" && value.length < 500)
    .map(([key, value]) => [key.toLowerCase(), value]));
  const languages = (kind: string) => [...new Set((probe.streams ?? [])
    .filter((stream) => stream.codec_type === kind)
    .map((stream) => stream.tags?.language?.toLowerCase().trim())
    .filter((value): value is string => Boolean(value && value !== "und")))];
  return {
    ...existing,
    durationSec: numeric(probe.format?.duration) ? Math.round(numeric(probe.format?.duration)!) : existing.durationSec,
    width: video?.width ?? existing.width,
    height: video?.height ?? existing.height,
    videoCodec: video?.codec_name ?? existing.videoCodec,
    audioCodec: audio?.codec_name ?? existing.audioCodec,
    bitrate: numeric(probe.format?.bit_rate) ?? existing.bitrate,
    formatName: probe.format?.format_name ?? existing.formatName,
    formatTags: { ...existing.formatTags, ...formatTags },
    audioLanguages: languages("audio").length ? languages("audio") : existing.audioLanguages,
    subtitleLanguages: languages("subtitle").length ? languages("subtitle") : existing.subtitleLanguages,
    source: "probe",
    probedAt: new Date().toISOString(),
  };
}
