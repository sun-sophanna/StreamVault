export function nativeTelegramLink(chatId: string | null, messageId: number | null): string | null {
  if (!chatId || !messageId || !Number.isSafeInteger(messageId) || messageId < 1) return null;
  const channelId = chatId.replace(/^-100/, "").replace(/^-/, "");
  return /^\d+$/.test(channelId) ? `https://t.me/c/${channelId}/${messageId}` : null;
}

export function firstTelegramLocation(...locations: Array<{ chatId: string | null; messageId: number | null; accessHash?: string | null }>) {
  return locations.find((location) => location.chatId && typeof location.messageId === "number" && Number.isSafeInteger(location.messageId) && location.messageId > 0) ?? null;
}
