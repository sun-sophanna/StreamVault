import { Api } from "teleproto";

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
