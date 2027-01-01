import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { BadRequestException, Inject, Injectable, NotFoundException, OnModuleDestroy, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { FileSource, MediaType } from "@streamvault/shared";
import IORedis from "ioredis";
import { Api } from "teleproto";
import { DataSource } from "typeorm";
import { AuditLog } from "../audit/audit-log.entity";
import { MediaService } from "../media/media.service";
import { TelegramImportQueue } from "../telegram/telegram-import.queue";
import { TelegramImportService } from "../telegram/telegram-import.service";
import { ImportMode } from "../telegram/telegram-import.dto";
import { MediaIndexService } from "../telegram/media-index.service";
import { mediaFromMessage } from "../telegram/telegram-media";
import { TelegramService } from "../telegram/telegram.service";
import { isAccountBlocked } from "../auth/account-status";
import { PermissionService } from "../auth/permission.service";
import { TelegramRateLimiter } from "../telegram/telegram-rate-limiter.service";
import { User } from "../users/user.entity";
import { parseByteRange } from "../streaming/range";
import { BrowserAddDto, BrowserItemDto, BrowserMediaQueryDto, ChatsQueryDto } from "./browser.dto";
import { browserImageMime, browserImageSizes, emojiDivider, groupAlbums, isMarkedAdvertisement, matchesFolder } from "./browser-utils";

type BrowserFilter = Api.DialogFilter | Api.DialogFilterChatlist;
interface ChatCursor { offsetDate: number; offsetId: number; offsetPeer: string }
type CachedBrowserRow = Record<string, unknown> & { messageId: number; groupedId?: string | null };
type CachedBrowserEntry = CachedBrowserRow | { type: "album"; groupedId: string; items: CachedBrowserRow[] };
const isAlbumEntry = (entry: CachedBrowserEntry): entry is Extract<CachedBrowserEntry, { items: CachedBrowserRow[] }> =>
  entry.type === "album" && "items" in entry;
const imageCacheDir = join(tmpdir(), "streamvault-browser-images");

@Injectable()
export class TelegramBrowserService implements OnModuleDestroy {
  private readonly redis: IORedis;
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(TelegramImportService) private readonly imports: TelegramImportService,
    @Inject(TelegramImportQueue) private readonly queue: TelegramImportQueue,
    @Inject(MediaIndexService) private readonly index: MediaIndexService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(PermissionService) private readonly permissions: PermissionService,
    @Inject(TelegramRateLimiter) private readonly limiter: TelegramRateLimiter,
  ) { this.redis = new IORedis(config.getOrThrow<string>("REDIS_URL"), { maxRetriesPerRequest: 2 }); }

  async onModuleDestroy(): Promise<void> { await this.redis.quit(); }

  async jobStatus(id: string, userId: string) {
    return this.cached(`job:${userId}:${id}`, 2, () => this.queue.status(id, userId));
  }

  private async inChat<T>(operation: () => Promise<T>): Promise<T> {
    try { return await this.telegram.retry(operation); }
    catch (error) {
      if (error instanceof Error && /CHANNEL_PRIVATE|USER_NOT_PARTICIPANT|PEER_ID_INVALID|CHAT_ID_INVALID|CHANNEL_INVALID/i.test(error.message))
        throw new NotFoundException("Chat unavailable; join it with the Telegram account first");
      throw error;
    }
  }

  private async cached<T>(key: string, seconds: number, load: () => Promise<T>): Promise<T> {
    const cached = await this.redis.get(`streamvault:browser:${key}`);
    if (cached) return JSON.parse(cached) as T;
    const value = await load();
    await this.redis.set(`streamvault:browser:${key}`, JSON.stringify(value), "EX", seconds);
    return value;
  }

  private async filters(): Promise<BrowserFilter[]> {
    const client = await this.telegram.getMtprotoClient();
    const response = await this.telegram.retry(() => client.invoke(new Api.messages.GetDialogFilters()));
    return response.filters.filter((filter): filter is BrowserFilter => filter instanceof Api.DialogFilter || filter instanceof Api.DialogFilterChatlist);
  }

  async folders() {
    return this.cached("folders", 60, async () => [
      { id: "all", title: "All chats", emoji: null },
      ...(await this.filters()).map((filter) => ({ id: String(filter.id), title: filter.title.text, emoji: filter.emoticon ?? null })),
      { id: "archived", title: "Archived", emoji: null },
    ]);
  }

  private decodeCursor(value?: string): ChatCursor | null {
    if (!value) return null;
    try {
      const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as ChatCursor;
      if (!Number.isSafeInteger(parsed.offsetDate) || !Number.isSafeInteger(parsed.offsetId) || !/^-?\d+$/.test(parsed.offsetPeer)) throw new Error("Invalid cursor");
      return parsed;
    } catch { throw new BadRequestException("Invalid chat cursor"); }
  }

  private async explicitFolderChats(filter: BrowserFilter, user: User) {
    const client = await this.telegram.getMtprotoClient();
    const peers = [...filter.pinnedPeers, ...filter.includePeers].filter((peer) => peer instanceof Api.InputPeerChannel || peer instanceof Api.InputPeerChat);
    const unique = [...new Map(peers.map((peer) => [`${peer.className}:${peer instanceof Api.InputPeerChannel ? peer.channelId.toString() : peer.chatId.toString()}`, peer])).values()];
    const items: Array<Record<string, unknown> & { id: string; title: string; lastMessageDate: string | null }> = [];
    for (const batch of unique.length ? [unique] : []) {
      const dialogPeers = batch.map((peer) => new Api.InputDialogPeer({ peer })) as unknown as Api.TypeEntityLike[];
      const result = await this.telegram.retry(() => client.invoke(new Api.messages.GetPeerDialogs({ peers: dialogPeers })));
      const entities = new Map(result.chats.filter((entity): entity is Api.Channel | Api.Chat => entity instanceof Api.Channel || entity instanceof Api.Chat)
        .map((entity) => [entity.id.toString(), entity]));
      for (const dialog of result.dialogs) {
        if (!(dialog instanceof Api.Dialog)) continue;
        const chatId = dialog.peer instanceof Api.PeerChannel ? dialog.peer.channelId.toString() : dialog.peer instanceof Api.PeerChat ? dialog.peer.chatId.toString() : null;
        if (!chatId) continue;
        const entity = entities.get(chatId);
        if (!entity) continue;
        const notify = dialog.notifySettings;
        const muted = Boolean(notify && "muteUntil" in notify && typeof notify.muteUntil === "number" && notify.muteUntil > Math.floor(Date.now() / 1000));
        if (!matchesFolder(filter, entity, muted, dialog.unreadCount > 0, dialog.folderId === 1)) continue;
        const message = result.messages.find((item): item is Api.Message | Api.MessageService =>
          (item instanceof Api.Message || item instanceof Api.MessageService) && item.id === dialog.topMessage &&
          (item.peerId instanceof Api.PeerChannel && item.peerId.channelId.toString() === chatId || item.peerId instanceof Api.PeerChat && item.peerId.chatId.toString() === chatId));
        const type = entity instanceof Api.Chat ? "group" : entity.megagroup ? "supergroup" : "channel";
        const hasAvatar = Boolean(entity.photo && !(entity.photo instanceof Api.ChatPhotoEmpty));
        items.push({ id: chatId, title: entity.title, type, isForum: entity instanceof Api.Channel && Boolean(entity.forum),
          memberCount: "participantsCount" in entity ? entity.participantsCount ?? null : null,
          lastMessageDate: message ? new Date(message.date * 1000).toISOString() : null,
          hasAvatar, avatarUrl: hasAvatar ? await this.imageUrl("avatar", chatId, undefined, user) : null });
      }
    }
    return [...new Map(items.map((item) => [item.id, item])).values()]
      .sort((a, b) => (b.lastMessageDate ?? "").localeCompare(a.lastMessageDate ?? "") || a.id.localeCompare(b.id));
  }

  private decodeOffsetCursor(value?: string) {
    if (!value) return 0;
    try {
      const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as { offset: number };
      if (!Number.isSafeInteger(parsed.offset) || parsed.offset < 0) throw new Error("Invalid cursor");
      return parsed.offset;
    } catch { throw new BadRequestException("Invalid chat cursor"); }
  }

  async chats(folderId: string, query: ChatsQueryDto, user: User) {
    const cacheKey = `chats:v6:${user.id}:${folderId}:${query.cursor ?? ""}:${query.limit}:${query.q ?? ""}`;
    return this.cached(cacheKey, 45, async () => {
      const systemFolder = folderId === "all" || folderId === "archived";
      const filter = systemFolder ? null : (await this.filters()).find((item) => item.id === Number(folderId));
      if (!systemFolder && !filter) throw new NotFoundException("Chat folder not found");
      if (filter && (filter instanceof Api.DialogFilterChatlist || !filter.groups && !filter.broadcasts)) {
        const all = await this.cached(`folder-members:v3:${user.id}:${folderId}`, 300, () => this.explicitFolderChats(filter, user));
        const matches = query.q ? all.filter((item) => item.title.toLocaleLowerCase().includes(query.q!.toLocaleLowerCase())) : all;
        const offset = this.decodeOffsetCursor(query.cursor);
        const next = offset + query.limit;
        return { items: matches.slice(offset, next), nextCursor: next < matches.length ? Buffer.from(JSON.stringify({ offset: next })).toString("base64url") : null };
      }
      const client = await this.telegram.getMtprotoClient();
      const cursor = this.decodeCursor(query.cursor);
      let offsetDate = cursor?.offsetDate;
      let offsetId = cursor?.offsetId;
      let offsetPeer: Api.TypeInputPeer | undefined;
      let lastPeerId = cursor?.offsetPeer;
      if (cursor) {
        try { offsetPeer = await client.getInputEntity(cursor.offsetPeer); }
        catch { throw new BadRequestException("Invalid chat cursor"); }
      }
      const items: Array<Record<string, unknown>> = [];
      let more = false;
      for (let batch = 0; batch < 10 && items.length < query.limit; batch++) {
        const dialogs = await this.telegram.retry(() => client.getDialogs({ limit: Math.max(query.limit * 3, 30), offsetDate, offsetId, offsetPeer, ignoreMigrated: true,
          folder: folderId === "archived" ? 1 : 0 }));
        if (!dialogs.length) { more = false; break; }
        let lastProcessed = dialogs[0]!;
        for (const dialog of dialogs) {
          lastProcessed = dialog;
          if (folderId === "all" && dialog.archived) continue;
          const entity = dialog.entity;
          if (!(entity instanceof Api.Channel || entity instanceof Api.Chat)) continue;
          const chatId = entity.id.toString();
          const notify = dialog.dialog.notifySettings;
          const muted = Boolean(notify && "muteUntil" in notify && typeof notify.muteUntil === "number" && notify.muteUntil > Math.floor(Date.now() / 1000));
          const matched = matchesFolder(filter ?? null, entity, muted, dialog.unreadCount > 0, dialog.archived);
          if (!matched || query.q && !entity.title.toLocaleLowerCase().includes(query.q.toLocaleLowerCase())) continue;
          const type = entity instanceof Api.Chat ? "group" : entity.megagroup ? "supergroup" : "channel";
          const hasAvatar = Boolean(entity.photo && !(entity.photo instanceof Api.ChatPhotoEmpty));
          items.push({ id: chatId, title: entity.title, type, isForum: entity instanceof Api.Channel && Boolean(entity.forum),
            memberCount: "participantsCount" in entity ? entity.participantsCount ?? null : null,
            lastMessageDate: dialog.date ? new Date(dialog.date * 1000).toISOString() : null, hasAvatar,
            avatarUrl: hasAvatar ? await this.imageUrl("avatar", chatId, undefined, user) : null });
          if (items.length >= query.limit) break;
        }
        const last = lastProcessed;
        offsetDate = last.date ?? 0;
        offsetId = last.message?.id ?? 0;
        offsetPeer = last.inputEntity;
        lastPeerId = last.id?.toString();
        more = items.length >= query.limit || dialogs.length >= Math.max(query.limit * 3, 30);
        if (!more || !offsetPeer) break;
      }
      return { items, nextCursor: more && lastPeerId ? Buffer.from(JSON.stringify({ offsetDate, offsetId, offsetPeer: lastPeerId })).toString("base64url") : null };
    });
  }

  async requireChat(chatId: string): Promise<Api.Channel | Api.Chat> {
    if (!/^\d+$/.test(chatId)) throw new BadRequestException("Invalid chat ID");
    const client = await this.telegram.getMtprotoClient();
    for (const marked of [`-100${chatId}`, `-${chatId}`]) {
      try {
        const entity = await this.telegram.retry(() => client.getEntity(marked));
        if ((entity instanceof Api.Channel || entity instanceof Api.Chat) && entity.id.toString() === chatId && !entity.left) return entity;
      } catch { /* Try the other peer type or joined dialogs. */ }
    }
    try {
      const entity = await this.imports.resolveSource(chatId);
      if (!entity.left) return entity;
    }
    catch { throw new NotFoundException("Chat unavailable; join it with the Telegram account first"); }
    throw new NotFoundException("Chat unavailable; join it with the Telegram account first");
  }

  async topics(chatId: string) {
    return this.cached(`topics:${chatId}`, 45, async () => {
      const entity = await this.requireChat(chatId);
      if (!(entity instanceof Api.Channel) || !entity.forum) return [];
      const client = await this.telegram.getMtprotoClient();
      const all: Api.ForumTopic[] = [];
      let offsetDate = 0;
      let offsetId = 0;
      let offsetTopic = 0;
      for (let page = 0; page < 20; page++) {
        const response = await this.inChat(() => client.getForumTopics(entity, { limit: 100, offsetDate, offsetId, offsetTopic }));
        const batch = response.topics.filter((topic): topic is Api.ForumTopic => topic instanceof Api.ForumTopic);
        all.push(...batch);
        if (batch.length < 100) break;
        const last = batch.at(-1)!;
        offsetDate = last.date;
        offsetId = last.topMessage;
        offsetTopic = last.id;
      }
      const topics: Array<{ id: number; title: string; iconEmoji: string | null; iconColor: number; lastMessageDate: string | null }> = all
        .map((topic) => ({ id: topic.id, title: topic.title, iconEmoji: topic.iconEmojiId?.toString() ?? null, iconColor: topic.iconColor,
          lastMessageDate: new Date(topic.date * 1000).toISOString() }));
      if (!topics.some((topic) => topic.id === 1)) topics.unshift({ id: 1, title: "General", iconEmoji: null, iconColor: 0, lastMessageDate: null });
      return topics;
    });
  }

  async mediaPage(chatId: string, query: BrowserMediaQueryDto, user: User) {
    const key = `media:v2:${user.id}:${chatId}:${query.topicId ?? 0}:${query.type}:${query.cursor ?? 0}:${query.limit}`;
    const page = await this.cached(key, 30, async () => {
      const entity = await this.requireChat(chatId);
      const client = await this.telegram.getMtprotoClient();
      const filter = query.type === "photo" ? new Api.InputMessagesFilterPhotos() : query.type === "video" ? new Api.InputMessagesFilterVideo() : query.topicId ? new Api.InputMessagesFilterEmpty() : undefined;
      const messages = await this.inChat(() => client.getMessages(entity, { limit: Math.min(query.limit * 3, 100), offsetId: query.cursor ?? 0,
        filter, topMsgId: query.topicId }));
      const adGroups = new Set(messages.flatMap((message) =>
        message instanceof Api.Message && message.groupedId && isMarkedAdvertisement(message)
          ? [message.groupedId.toString()]
          : []));
      const rows: CachedBrowserRow[] = [];
      for (const message of messages) {
        if (!(message instanceof Api.Message)) continue;
        if (isMarkedAdvertisement(message) || message.groupedId && adGroups.has(message.groupedId.toString())) continue;
        const metadata = mediaFromMessage(message);
        if (!metadata) {
          if (query.type === "all") { const emoji = emojiDivider(message); if (emoji) rows.push({ type: "divider", emoji, date: new Date(message.date * 1000).toISOString(), messageId: message.id }); }
          continue;
        }
        if (query.type === "photo" && metadata.type !== "image" || query.type === "video" && metadata.type !== "video") continue;
        const kind = metadata.type === "image" ? "photo" : message.media instanceof Api.MessageMediaDocument && message.media.document instanceof Api.Document && message.media.document.attributes.some((attribute) => attribute instanceof Api.DocumentAttributeAnimated) ? "animation" : "video";
        rows.push({ type: "media", chatId, messageId: message.id, kind, width: metadata.width ?? null, height: metadata.height ?? null,
          duration: metadata.durationSec ?? null, size: metadata.size, mime: metadata.mime, caption: metadata.caption ?? "", date: new Date(message.date * 1000).toISOString(),
          thumbnailUrl: await this.imageUrl("thumb", chatId, message.id, user),
          previewUrl: await this.imageUrl("preview", chatId, message.id, user), telegramUniqueId: metadata.uniqueId,
          groupedId: message.groupedId?.toString() ?? null });
      }
      const selected = rows.slice(0, query.limit);
      const boundary = selected.at(-1)?.groupedId;
      if (boundary) for (const row of rows.slice(query.limit)) { if (row.groupedId === boundary) selected.push(row); else break; }
      const lastId = selected.length >= query.limit ? selected.at(-1)?.messageId : messages.at(-1)?.id;
      return { items: groupAlbums(selected), nextCursor: (rows.length > selected.length || messages.length >= Math.min(query.limit * 3, 100)) && lastId ? lastId : null };
    });
    const rows = page.items.flatMap((entry) => isAlbumEntry(entry) ? entry.items : [entry]);
    const imported = await this.index.importedUniqueIds(rows.flatMap((row) =>
      typeof row.telegramUniqueId === "string" ? [row.telegramUniqueId] : []));
    const withLibraryStatus = (row: CachedBrowserRow) => {
      const { telegramUniqueId, ...publicRow } = row;
      return typeof telegramUniqueId === "string"
        ? { ...publicRow, alreadyInLibrary: imported.has(telegramUniqueId) }
        : publicRow;
    };
    return {
      ...page,
      items: page.items.map((entry) => isAlbumEntry(entry)
        ? { ...entry, items: entry.items.map(withLibraryStatus) }
        : withLibraryStatus(entry)),
    };
  }

  private async imageUrl(kind: "avatar" | "thumb" | "preview", chatId: string, messageId: number | undefined, user: User) {
    const token = await this.jwt.signAsync({ sub: user.id, ver: user.authTokenVersion, purpose: "telegram-browser-image", kind, chatId, messageId },
      { secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"), expiresIn: "30m" });
    const path = kind === "avatar" ? `/telegram/browser/chats/${chatId}/avatar` : `/telegram/browser/media/${chatId}/${messageId}/${kind}`;
    const base = this.config.get<string>("API_PUBLIC_URL") ?? `http://localhost:${this.config.get<number>("PORT") ?? 3000}`;
    return new URL(`${path}?token=${encodeURIComponent(token)}`, base).toString();
  }

  async previewUrl(chatId: string, messageId: number, user: User) { return this.imageUrl("preview", chatId, messageId, user); }

  async playback(chatId: string, messageId: number, user: User) {
    const metadata = await this.videoMetadata(chatId, messageId);
    const token = await this.jwt.signAsync(
      {
        sub: user.id,
        ver: user.authTokenVersion,
        purpose: "telegram-browser-playback",
        chatId,
        messageId,
      },
      {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
        expiresIn: "10m",
      },
    );
    const base =
      this.config.get<string>("API_PUBLIC_URL") ??
      `http://localhost:${this.config.get<number>("PORT") ?? 3000}`;
    return {
      url: new URL(
        `/telegram/browser/media/${chatId}/${messageId}/stream?token=${encodeURIComponent(token)}`,
        base,
      ).toString(),
      mime: metadata.mime,
      expiresIn: 600,
    };
  }

  private async videoMetadata(chatId: string, messageId: number) {
    return this.cached(`video:${chatId}:${messageId}`, 30, async () => {
      const source = await this.requireChat(chatId);
      const client = await this.telegram.getMtprotoClient();
      const messages = await this.inChat(() =>
        client.getMessages(source, { ids: messageId }),
      );
      const message = messages[0];
      const metadata =
        message instanceof Api.Message ? mediaFromMessage(message) : null;
      if (!metadata || metadata.type !== "video" || metadata.size <= 0)
        throw new NotFoundException("Video unavailable");
      const record = await this.imports.ensureSource(source);
      return { channelId: record.id, size: metadata.size, mime: metadata.mime };
    });
  }

  async stream(
    chatId: string,
    messageId: number,
    token: string,
    rangeHeader: string | undefined,
    response: ServerResponse,
  ) {
    let payload: {
      sub: string;
      ver: number;
      purpose: string;
      chatId: string;
      messageId: number;
    };
    try {
      payload = await this.jwt.verifyAsync(token, {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
      });
    } catch {
      throw new UnauthorizedException("Playback link expired");
    }
    const user = await this.db
      .getRepository(User)
      .findOneBy({ id: payload.sub });
    if (
      !user ||
      isAccountBlocked(user) ||
      payload.ver !== user.authTokenVersion ||
      payload.purpose !== "telegram-browser-playback" ||
      payload.chatId !== chatId ||
      payload.messageId !== messageId ||
      !(await this.permissions.forUser(user)).includes("import.run")
    )
      throw new UnauthorizedException("Invalid playback link");
    await this.limiter.check(`browser:stream:${user.id}`, 120);
    const metadata = await this.videoMetadata(chatId, messageId);
    const range = parseByteRange(rangeHeader, metadata.size);
    if (!range) {
      response.statusCode = 416;
      response.setHeader("Content-Range", `bytes */${metadata.size}`);
      response.end();
      return;
    }
    const end = Math.min(range.end, range.start + 4 * 1024 * 1024 - 1);
    const source = await this.telegram.downloadRange(
      metadata.channelId,
      messageId,
      range.start,
      end,
      null,
      metadata.size,
    );
    response.statusCode = 206;
    response.setHeader("Content-Type", metadata.mime);
    response.setHeader("Accept-Ranges", "bytes");
    response.setHeader(
      "Content-Range",
      `bytes ${range.start}-${end}/${metadata.size}`,
    );
    response.setHeader("Content-Length", String(end - range.start + 1));
    response.setHeader("Cache-Control", "private, no-store");
    await pipeline(source, response);
  }

  async image(kind: "avatar" | "thumb" | "preview", chatId: string, messageId: number | undefined, token: string) {
    let payload: { sub: string; ver: number; purpose: string; kind: string; chatId: string; messageId?: number };
    try { payload = await this.jwt.verifyAsync(token, { secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET") }); }
    catch { throw new UnauthorizedException("Image link expired"); }
    const user = await this.db.getRepository(User).findOneBy({ id: payload.sub });
    if (!user || isAccountBlocked(user) || payload.ver !== user.authTokenVersion || payload.purpose !== "telegram-browser-image" || payload.kind !== kind || payload.chatId !== chatId || payload.messageId !== messageId ||
      !(await this.permissions.forUser(user)).includes("import.run"))
      throw new UnauthorizedException("Invalid image link");
    await this.limiter.check(`browser:image:${user.id}`, 300);
    const key = createHash("sha256").update(`v5:${kind}:${chatId}:${messageId ?? ""}`).digest("hex");
    await mkdir(imageCacheDir, { recursive: true });
    const path = join(imageCacheDir, key);
    try { const bytes = await readFile(path); const mime = browserImageMime(bytes); if (mime) return { bytes, mime, etag: `"${createHash("sha256").update(bytes).digest("hex")}"` }; }
    catch { /* Cache miss. */ }
    const entity = await this.requireChat(chatId);
    const client = await this.telegram.getMtprotoClient();
    let downloaded: Buffer | string | undefined;
    if (kind === "avatar") downloaded = await this.inChat(() => client.downloadProfilePhoto(entity, { isBig: false }));
    else {
      const messages = await this.inChat(() => client.getMessages(entity, { ids: messageId! }));
      const message = messages[0];
      if (!(message instanceof Api.Message) || !mediaFromMessage(message)) throw new NotFoundException("Thumbnail not found");
      const media = message.media;
      if (!(media instanceof Api.MessageMediaPhoto || media instanceof Api.MessageMediaDocument)) throw new NotFoundException("Thumbnail not found");
      const sizes = media instanceof Api.MessageMediaPhoto && media.photo instanceof Api.Photo ? media.photo.sizes :
        media instanceof Api.MessageMediaDocument && media.document instanceof Api.Document ? media.document.thumbs ?? [] : [];
      const candidates = browserImageSizes(sizes, kind);
      if (candidates.length === 0) throw new NotFoundException("Thumbnail unavailable");
      for (const size of candidates) {
        try {
          const bytes = await this.inChat(() => client.downloadMedia(media, { thumb: sizes.indexOf(size) }));
          if (Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 2 * 1024 * 1024 && browserImageMime(bytes)) {
            downloaded = bytes;
            break;
          }
        } catch (error) {
          if (!(error instanceof Error) || !/THUMB|LOCATION_INVALID|FILE_ID_INVALID|FILE_REFERENCE_EXPIRED/i.test(error.message)) throw error;
        }
      }
    }
    if (!Buffer.isBuffer(downloaded) || downloaded.length === 0 || downloaded.length > 2 * 1024 * 1024 || !browserImageMime(downloaded)) throw new NotFoundException("Image unavailable");
    const temporary = `${path}-${randomUUID()}`;
    await writeFile(temporary, downloaded);
    await rename(temporary, path);
    return { bytes: downloaded, mime: browserImageMime(downloaded)!, etag: `"${createHash("sha256").update(downloaded).digest("hex")}"` };
  }

  async add(dto: BrowserAddDto, user: User) {
    await this.imports.requireFolder(dto.folderId);
    const results: Array<Record<string, unknown>> = [];
    const copyGroups = new Map<string, number[]>();
    for (const item of dto.items) {
      try {
        const source = await this.requireChat(item.chatId);
        const client = await this.telegram.getMtprotoClient();
        const messages = await this.inChat(() => client.getMessages(source, { ids: item.messageId }));
        const message = messages[0];
        const media = message instanceof Api.Message ? mediaFromMessage(message) : null;
        if (!media) { results.push({ ...item, status: "skipped", reason: "no_media" }); continue; }
        const existing = await this.index.findImported(media.uniqueId);
        if (existing) { results.push({ ...item, status: "skipped", reason: "duplicate", fileId: existing.id, mime: existing.mime,
          streamTokenUrl: existing.mime.startsWith("video/") ? `/stream/${existing.id}/token` : null }); continue; }
        if (dto.mode === "reference") {
          const record = await this.imports.ensureSource(source);
          const saved = await this.index.saveMedia({ channelId: record.id, messageId: item.messageId, media, source: FileSource.Import,
            folderId: dto.folderId, ownerId: user.id, originalChatId: source.id.toString(), originalMessageId: item.messageId, isReference: true });
          results.push({ ...item, status: saved.duplicate ? "skipped" : "added", fileId: saved.file.id, mime: media.mime,
            streamTokenUrl: media.mime.startsWith("video/") ? `/stream/${saved.file.id}/token` : null });
        } else {
          copyGroups.set(item.chatId, [...(copyGroups.get(item.chatId) ?? []), item.messageId]);
          results.push({ ...item, status: "queued" });
        }
      } catch (error) { results.push({ ...item, status: "error", reason: error instanceof NotFoundException ? "chat_unavailable" : "add_failed" }); }
    }
    for (const [chatId, messageIds] of copyGroups) {
      try {
        const job = await this.queue.enqueue({ source: chatId, messageIds, folderId: dto.folderId, mode: ImportMode.Copy }, user.id);
        for (const result of results) if (result.chatId === chatId && result.status === "queued") result.jobId = job.id;
      } catch {
        for (const result of results) if (result.chatId === chatId && result.status === "queued") {
          result.status = "error";
          result.reason = "copy_unavailable";
        }
      }
    }
    await this.db.getRepository(AuditLog).save({ actorId: user.id, action: "telegram.browser.add", targetType: "telegram_browser", targetId: user.id,
      details: { before: null, after: { mode: dto.mode, folderId: dto.folderId ?? null, results } } });
    return { results };
  }

  async links(items: BrowserItemDto[]) {
    const key = createHash("sha256").update(JSON.stringify(items)).digest("hex");
    return this.cached(`links:${key}`, 60, async () => {
      const lines: string[] = [];
      for (const item of items) {
        const chat = await this.requireChat(item.chatId);
        const telegram = chat instanceof Api.Channel && chat.username ? `https://t.me/${chat.username}/${item.messageId}` : `https://t.me/c/${item.chatId}/${item.messageId}`;
        lines.push(`${telegram}\nstreamvault:telegram:${item.chatId}:${item.messageId}`);
      }
      return { text: lines.join("\n\n") };
    });
  }

  async createMedia(items: BrowserItemDto[], user: User) {
    const client = await this.telegram.getMtprotoClient();
    const inspected = [];
    for (const item of items) {
      const source = await this.requireChat(item.chatId);
      const messages = await this.inChat(() => client.getMessages(source, { ids: item.messageId }));
      const message = messages[0];
      if (message instanceof Api.Message) inspected.push(mediaFromMessage(message));
    }
    const firstVideo = inspected.find((item) => item?.type === "video");
    if (!firstVideo) throw new BadRequestException("Select at least one video");
    const added = await this.add({ items, mode: "reference" }, user);
    const files = added.results.filter((result) => typeof result.fileId === "string");
    const videos = files.filter((result) => String(result.mime).startsWith("video/"));
    if (!videos.length) throw new BadRequestException("Select at least one video");
    const poster = files.find((result) => String(result.mime).startsWith("image/"));
    const title = firstVideo.caption?.split("\n")[0]?.trim().slice(0, 255) || firstVideo.fileName.replace(/\.[^.]+$/, "");
    const slug = `telegram-${Date.now()}-${randomUUID().slice(0, 8)}`;
    const draft = await this.media.createMedia({ type: videos.length > 1 ? MediaType.Series : MediaType.Movie, slug, originalTitle: title,
      fileId: videos.length > 1 ? null : String(videos[0]!.fileId), posterFileId: poster ? String(poster.fileId) : null });
    if (videos.length > 1) {
      const season = await this.media.createSeason(draft.id, 1);
      for (const [index, file] of videos.entries()) await this.media.createEpisode(season.id, { number: index + 1, fileId: String(file.fileId) });
    }
    return { mediaId: draft.id, url: `/admin/media/${draft.id}`, added };
  }
}
