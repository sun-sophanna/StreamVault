import { Api } from "teleproto";

export function browserImageMime(bytes: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export function browserImageSizes(sizes: Api.TypePhotoSize[], kind: "thumb" | "preview"): Api.TypePhotoSize[] {
  const eligible = sizes.flatMap((size) => {
    const bytes = size instanceof Api.PhotoSize ? size.size :
      size instanceof Api.PhotoSizeProgressive ? size.sizes.at(-1) ?? 0 :
      size instanceof Api.PhotoCachedSize || size instanceof Api.PhotoStrippedSize ? size.bytes.length : 0;
    if (bytes <= 0 || bytes > 1024 * 1024) return [];
    const pixels = size instanceof Api.PhotoSize || size instanceof Api.PhotoSizeProgressive || size instanceof Api.PhotoCachedSize ? size.w * size.h : 0;
    return [{ size, bytes, pixels }];
  }).sort((a, b) => {
    const strippedA = a.size instanceof Api.PhotoStrippedSize ? 1 : 0;
    const strippedB = b.size instanceof Api.PhotoStrippedSize ? 1 : 0;
    return strippedA - strippedB || (kind === "thumb" ? a.pixels - b.pixels || a.bytes - b.bytes : b.pixels - a.pixels || b.bytes - a.bytes);
  });
  return eligible.map(({ size }) => size);
}

export function pickBrowserImageSize(sizes: Api.TypePhotoSize[], kind: "thumb" | "preview"): Api.TypePhotoSize | null {
  return browserImageSizes(sizes, kind)[0] ?? null;
}

export function peerId(peer: Api.TypeInputPeer): string | null {
  if (peer instanceof Api.InputPeerChannel) return peer.channelId.toString();
  if (peer instanceof Api.InputPeerChat) return peer.chatId.toString();
  return null;
}

export function matchesFolder(filter: Api.DialogFilter | Api.DialogFilterChatlist | null, entity: Api.Channel | Api.Chat, muted = false, unread = true, archived = false): boolean {
  if (!filter) return true;
  const id = entity.id.toString();
  if (filter instanceof Api.DialogFilter && filter.excludePeers.some((peer) => peerId(peer) === id)) return false;
  if (filter.pinnedPeers.some((peer) => peerId(peer) === id) || filter.includePeers.some((peer) => peerId(peer) === id)) return true;
  if (filter instanceof Api.DialogFilterChatlist) return false;
  if (filter.excludeArchived && archived || filter.excludeMuted && muted || filter.excludeRead && !unread) return false;
  return entity instanceof Api.Chat ? Boolean(filter.groups) : entity.megagroup ? Boolean(filter.groups) : Boolean(filter.broadcasts);
}

const emojiPiece = "(?:\\p{Regional_Indicator}{2}|\\p{Extended_Pictographic}\\uFE0F?\\p{Emoji_Modifier}?(?:\\u200D\\p{Extended_Pictographic}\\uFE0F?\\p{Emoji_Modifier}?)*|[0-9#*]\\uFE0F?\\u20E3)";
const emojiOnly = new RegExp(`^\\s*(?:${emojiPiece}\\s*){1,5}$`, "u");
export function emojiDivider(message: Api.Message): string | null {
  if (message.media) return null;
  const text = message.message.trim();
  if (!text) return null;
  const custom = message.entities?.filter((entity): entity is Api.MessageEntityCustomEmoji => entity instanceof Api.MessageEntityCustomEmoji) ?? [];
  if (custom.length > 5) return null;
  let normalized = message.message;
  for (const entity of [...custom].sort((a, b) => b.offset - a.offset)) {
    const covered = normalized.slice(entity.offset, entity.offset + entity.length);
    if (covered !== "\uFFFC" && !emojiOnly.test(covered)) return null;
    normalized = normalized.slice(0, entity.offset) + "😀" + normalized.slice(entity.offset + entity.length);
  }
  return emojiOnly.test(normalized.trim()) ? text : null;
}

const adLabel = /(?:^|\n)\s*(?:\[(?:ad|ads|sponsored|advertisement|promo)\]|(?:ad|ads|sponsored|advertisement|paid promotion|promoted post)\s*[:：-]|#(?:ad|ads|sponsored|advertisement|promo)\b|(?:ការផ្សាយពាណិជ្ជកម្ម|ផ្សាយពាណិជ្ជកម្ម)\s*[:：-]?)/iu;
export function isMarkedAdvertisement(message: Api.Message): boolean {
  return adLabel.test(message.message);
}

export function groupAlbums<T extends { messageId: number; groupedId?: string | null }>(items: T[]): Array<T | { type: "album"; groupedId: string; items: T[] }> {
  const groups = new Map<string, T[]>();
  for (const item of items) if (item.groupedId) groups.set(item.groupedId, [...(groups.get(item.groupedId) ?? []), item]);
  const seen = new Set<string>();
  const result: Array<T | { type: "album"; groupedId: string; items: T[] }> = [];
  for (const item of items) {
    if (!item.groupedId) { result.push(item); continue; }
    if (seen.has(item.groupedId)) continue;
    seen.add(item.groupedId);
    const group = groups.get(item.groupedId)!;
    result.push(group.length === 1 ? item : { type: "album", groupedId: item.groupedId, items: group.sort((a, b) => a.messageId - b.messageId) });
  }
  return result;
}
