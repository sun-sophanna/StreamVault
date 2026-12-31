export interface HlsRendition {
  height: number;
  width: number;
  videoKbps: number;
  audioKbps: number;
  bandwidth: number;
  directory: string;
}

const profiles = [
  { height: 480, videoKbps: 1400, audioKbps: 96 },
  { height: 720, videoKbps: 2800, audioKbps: 128 },
  { height: 1080, videoKbps: 5000, audioKbps: 192 },
] as const;

export function planHlsRenditions(
  sourceWidth: number,
  sourceHeight: number,
): HlsRendition[] {
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  )
    return [];
  return profiles
    .filter((profile) => profile.height <= sourceHeight)
    .map((profile) => ({
      ...profile,
      width: Math.max(
        2,
        Math.round((sourceWidth * profile.height) / sourceHeight / 2) * 2,
      ),
      bandwidth: (profile.videoKbps + profile.audioKbps) * 1000,
      directory: `${profile.height}p`,
    }));
}

export function hlsMasterPlaylist(renditions: HlsRendition[]): string {
  return [
    "#EXTM3U",
    "#EXT-X-VERSION:6",
    ...renditions.flatMap((rendition) => [
      `#EXT-X-STREAM-INF:BANDWIDTH=${rendition.bandwidth},RESOLUTION=${rendition.width}x${rendition.height}`,
      `${rendition.directory}/index.m3u8`,
    ]),
    "",
  ].join("\n");
}

export function hlsMasterPath(token: string, fileId: string): string {
  return `/hls/${encodeURIComponent(token)}/${fileId}/master.m3u8`;
}

export function validateHlsPlaylist(
  playlist: string,
  kind: "master" | "variant",
): string {
  const allowed =
    kind === "master"
      ? /^(?:480|720|1080)p\/index\.m3u8$/
      : /^segment_\d{5,}\.ts$/;
  return playlist
    .split(/\r?\n/)
    .map((line) => {
      if (!line || line.startsWith("#")) return line;
      if (!allowed.test(line)) throw new Error("Invalid HLS playlist asset");
      return line;
    })
    .join("\n");
}
