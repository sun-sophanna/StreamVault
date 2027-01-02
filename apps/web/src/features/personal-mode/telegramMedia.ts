import bigInt from "big-integer";
import type { TelegramClient } from "teleproto";
import type { PersonalAlbumItem } from "./api";

const MAX_INLINE_VIDEO_BYTES = 32 * 1024 * 1024;
type Location = { chatId: string | null | undefined; messageId: number | null | undefined; accessHash?: string | null };

function peerId(chatId: string): string {
  return chatId.replace(/^-100/, "").replace(/^-/, "");
}

async function mediaMessage(client: TelegramClient, location: Location) {
  if (!location.chatId || !location.messageId) return null;
  const { Api } = await import("teleproto");
  let peer: string | InstanceType<typeof Api.InputPeerChannel> = location.chatId;
  if (location.accessHash && /^\d+$/.test(peerId(location.chatId))) {
    peer = new Api.InputPeerChannel({ channelId: bigInt(peerId(location.chatId)), accessHash: bigInt(location.accessHash) });
  } else {
    // A signed-in owner may already have this chat in their dialogs, which fills
    // Teleproto's entity cache when the database has no stored access hash.
    await client.getDialogs({ limit: 200 });
  }
  const messages = await client.getMessages(peer, { ids: location.messageId });
  return messages[0] ?? null;
}

function originalLocation(item: PersonalAlbumItem): Location {
  return { chatId: item.telegramChatId, messageId: item.telegramMessageId, accessHash: item.telegramAccessHash };
}

export async function downloadTelegramThumbnail(client: TelegramClient, item: PersonalAlbumItem): Promise<Blob | null> {
  const { Api } = await import("teleproto");
  const variant: Location = { chatId: item.thumbnailTelegramChatId, messageId: item.thumbnailTelegramMessageId,
    accessHash: item.thumbnailTelegramAccessHash };
  const usingVariant = Boolean(variant.chatId && variant.messageId);
  const message = await mediaMessage(client, usingVariant ? variant : originalLocation(item));
  if (!message) return null;
  let bytes = await client.downloadMedia(message, usingVariant ? undefined : { thumb: 0 });
  if ((!bytes || typeof bytes === "string" || bytes.length === 0) && item.kind === "image") {
    bytes = await client.downloadMedia(message);
  }
  if (!bytes || typeof bytes === "string" || bytes.length === 0) return null;
  const mime = message.media instanceof Api.MessageMediaDocument && message.media.document instanceof Api.Document
    ? message.media.document.mimeType : "image/jpeg";
  return new Blob([Uint8Array.from(bytes)], { type: mime.startsWith("image/") ? mime : "image/jpeg" });
}

export async function downloadTelegramShortVideo(client: TelegramClient, item: PersonalAlbumItem): Promise<Blob | null> {
  const { Api } = await import("teleproto");
  const message = await mediaMessage(client, originalLocation(item));
  if (!message || !(message.media instanceof Api.MessageMediaDocument) || !(message.media.document instanceof Api.Document)) return null;
  const document = message.media.document;
  if (Number(document.size.toString()) > MAX_INLINE_VIDEO_BYTES) return null;
  const bytes = await client.downloadMedia(message);
  if (!bytes || typeof bytes === "string" || bytes.length === 0) return null;
  return new Blob([Uint8Array.from(bytes)], { type: document.mimeType || "video/mp4" });
}
