import { Api } from "teleproto";
import { TelegramMedia } from "./media-index.service";

export function mediaFromMessage(message: Api.Message): TelegramMedia | null {
  const media = message.media;
  if (
    media instanceof Api.MessageMediaDocument &&
    media.document instanceof Api.Document
  ) {
    const document = media.document;
    const video = document.attributes.find(
      (attribute): attribute is Api.DocumentAttributeVideo =>
        attribute instanceof Api.DocumentAttributeVideo,
    );
    if (!document.mimeType.startsWith("video/") && !document.mimeType.startsWith("image/") && !video) return null;
    const filename = document.attributes.find(
      (attribute): attribute is Api.DocumentAttributeFilename =>
        attribute instanceof Api.DocumentAttributeFilename,
    );
    return {
      type: document.mimeType.startsWith("image/") ? "image" : "video",
      fileName: filename?.fileName ?? `${document.mimeType.startsWith("image/") ? "image" : "video"}-${message.id}`,
      size: Number(document.size),
      mime: document.mimeType,
      uniqueId: `document:${document.id.toString()}`,
      durationSec: video ? Math.round(video.duration) : undefined,
      width: video?.w,
      height: video?.h,
      caption: message.message,
    };
  }
  if (
    media instanceof Api.MessageMediaPhoto &&
    media.photo instanceof Api.Photo
  ) {
    const sizes = media.photo.sizes;
    const largest = [...sizes]
      .reverse()
      .find(
        (size) =>
          size instanceof Api.PhotoSize ||
          size instanceof Api.PhotoSizeProgressive,
      );
    const size =
      largest instanceof Api.PhotoSize
        ? largest.size
        : largest instanceof Api.PhotoSizeProgressive
          ? (largest.sizes.at(-1) ?? 0)
          : 0;
    const width =
      largest instanceof Api.PhotoSize ||
      largest instanceof Api.PhotoSizeProgressive
        ? largest.w
        : undefined;
    const height =
      largest instanceof Api.PhotoSize ||
      largest instanceof Api.PhotoSizeProgressive
        ? largest.h
        : undefined;
    return {
      type: "image",
      fileName: `photo-${message.id}.jpg`,
      size,
      mime: "image/jpeg",
      uniqueId: `photo:${media.photo.id.toString()}`,
      width,
      height,
      caption: message.message,
    };
  }
  return null;
}
