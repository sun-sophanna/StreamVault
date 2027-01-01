import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { test } from "node:test";
import bigInt from "big-integer";
import { Api } from "teleproto";
import { TelegramBrowserService } from "../src/telegram-browser/telegram-browser.service";
import { browserImageMime, browserImageSizes, emojiDivider, groupAlbums, isMarkedAdvertisement, matchesFolder, pickBrowserImageSize } from "../src/telegram-browser/browser-utils";
import type { User } from "../src/users/user.entity";

const chat = (id: number, title = `Chat ${id}`) => new Api.Chat({ id: bigInt(id), title } as ConstructorParameters<typeof Api.Chat>[0]);
const peer = (id: number) => new Api.InputPeerChat({ chatId: bigInt(id) });
const filter = new Api.DialogFilter({ id: 2, title: new Api.TextWithEntities({ text: "Groups", entities: [] }),
  pinnedPeers: [], includePeers: [peer(2)], excludePeers: [peer(3)], groups: true });
const user = { id: "user-id", authTokenVersion: 1 } as User;
function video(id: number, groupedId?: number, caption = "") {
  return new Api.Message({ id, peerId: new Api.PeerChat({ chatId: bigInt(2) }), date: 1700000000, message: caption,
    groupedId: groupedId ? bigInt(groupedId) : undefined,
    media: new Api.MessageMediaDocument({ document: new Api.Document({ id: bigInt(id + 500), accessHash: bigInt(1),
      fileReference: Buffer.alloc(0), date: 1700000000, mimeType: "video/mp4", size: bigInt(100), dcId: 1,
      attributes: [new Api.DocumentAttributeFilename({ fileName: `video-${id}.mp4` })] }) }) });
}
function browser(overrides: Record<string, unknown>) {
  return Object.assign(Object.create(TelegramBrowserService.prototype) as object, {
    redis: { get: async () => null, set: async () => "OK" },
    config: { getOrThrow: () => "test-secret", get: () => undefined },
    jwt: { signAsync: async () => "image-token" },
    telegram: { retry: async (run: () => Promise<unknown>) => run() },
    imports: { requireFolder: async () => undefined, resolveSource: async () => chat(2) },
    index: { alreadyImported: async () => false, importedUniqueIds: async () => new Set<string>(), findImported: async () => null },
    db: { getRepository: () => ({ save: async () => undefined }) },
    ...overrides,
  }) as unknown as TelegramBrowserService;
}

test("folder rules resolve explicit, excluded, and group chats", () => {
  assert.equal(matchesFolder(filter, chat(2)), true);
  assert.equal(matchesFolder(filter, chat(3)), false);
  assert.equal(matchesFolder(filter, chat(4)), true);
  assert.equal(matchesFolder(null, chat(4)), true);
});

test("folders hide account details and put All chats first", async () => {
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(),
    getMtprotoClient: async () => ({ invoke: async () => new Api.messages.DialogFilters({ filters: [filter] }) }) } });
  const result = await service.folders();
  assert.equal(result[0]?.id, "all");
  assert.equal(result[1]?.title, "Groups");
  assert.equal(result.at(-1)?.id, "archived");
  assert.equal(JSON.stringify(result).includes("phone"), false);
});

test("All chats requests the main folder and Archived requests the archive", async () => {
  const options: Array<{ folder?: number }> = [];
  const client = { getDialogs: async (value: { folder?: number }) => { options.push(value); return []; } };
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => client } });
  await service.chats("all", { limit: 10 }, user);
  await service.chats("archived", { limit: 10 }, user);
  assert.equal(options[0]?.folder, 0);
  assert.equal(options[1]?.folder, 1);
});

test("All chats excludes archived dialogs even when a client returns them", async () => {
  const dialogs = [
    { entity: chat(2), id: bigInt(-2), date: 1700000000, message: { id: 2 }, unreadCount: 0, archived: false, dialog: { notifySettings: null } },
    { entity: chat(3), id: bigInt(-3), date: 1699999999, message: { id: 3 }, unreadCount: 0, archived: true, dialog: { notifySettings: null } },
  ];
  const client = { getDialogs: async () => dialogs };
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => client } });
  const result = await service.chats("all", { limit: 10 }, user);
  assert.deepEqual(result.items.map((item) => item.id), ["2"]);
});

test("chat cursor continues after the last emitted dialog", async () => {
  const dialogs = [2, 4].map((id) => ({ entity: chat(id), id: bigInt(-id), date: 1700000000 - id, message: { id }, unreadCount: 0,
    archived: false, inputEntity: peer(id), dialog: { notifySettings: null } }));
  const client = { getDialogs: async (options: { offsetId?: number }) => options.offsetId ? dialogs.slice(1) : dialogs,
    getInputEntity: async () => peer(2) };
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => client } });
  const first = await service.chats("all", { limit: 1 }, user);
  assert.equal(first.items.length, 1);
  assert.ok(first.nextCursor);
  const second = await service.chats("all", { limit: 1, cursor: first.nextCursor }, user);
  assert.equal(second.items[0]?.id, "4");
});

test("a sparse custom folder scans another batch with an input peer", async () => {
  const skipped = Array.from({ length: 30 }, (_, index) => {
    const id = index + 10;
    return { entity: new Api.Channel({ id: bigInt(id), title: `Channel ${id}`, accessHash: bigInt(1) } as ConstructorParameters<typeof Api.Channel>[0]),
      id: bigInt(-1000000000000 - id), date: 1700000000 - id, message: { id }, unreadCount: 0, archived: false,
      inputEntity: new Api.InputPeerChannel({ channelId: bigInt(id), accessHash: bigInt(1) }), dialog: { notifySettings: null } };
  });
  const matching = { entity: chat(2), id: bigInt(-2), date: 1699999900, message: { id: 2 }, unreadCount: 0,
    archived: false, inputEntity: peer(2), dialog: { notifySettings: null } };
  let batches = 0;
  const client = { invoke: async () => new Api.messages.DialogFilters({ filters: [filter] }),
    getDialogs: async (options: { offsetPeer?: Api.TypeInputPeer; folder?: number }) => {
      batches++;
      if (batches === 1) return skipped;
      assert.ok(options.offsetPeer instanceof Api.InputPeerChannel);
      assert.equal(options.folder, 0);
      return [matching];
    } };
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => client } });
  const result = await service.chats("2", { limit: 1 }, user);
  assert.equal(result.items[0]?.id, "2");
  assert.equal(batches, 2);
});

test("an explicit Telegram folder resolves its listed chats without scanning recent dialogs", async () => {
  const explicit = new Api.DialogFilter({ id: 7, title: new Api.TextWithEntities({ text: "Saved chats", entities: [] }),
    pinnedPeers: [], includePeers: [peer(2), peer(4)], excludePeers: [] });
  const dialogs = [2, 4].map((id) => new Api.Dialog({ peer: new Api.PeerChat({ chatId: bigInt(id) }), topMessage: id,
    unreadCount: 0, folderId: id === 2 ? 1 : undefined, notifySettings: new Api.PeerNotifySettings({}) } as ConstructorParameters<typeof Api.Dialog>[0]));
  let scans = 0;
  let peerLookups = 0;
  const client = { invoke: async (request: unknown) => {
    if (request instanceof Api.messages.GetDialogFilters) return new Api.messages.DialogFilters({ filters: [explicit] });
    peerLookups++;
    return { dialogs, chats: [chat(2), chat(4)], messages: [] };
  },
    getDialogs: async () => { scans++; return []; } };
  const cache = new Map<string, string>();
  const service = browser({ redis: { get: async (key: string) => cache.get(key) ?? null,
    set: async (key: string, value: string) => { cache.set(key, value); return "OK"; } },
    telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => client } });
  const first = await service.chats("7", { limit: 1 }, user);
  assert.equal(first.items[0]?.id, "2");
  assert.ok(first.nextCursor);
  const second = await service.chats("7", { limit: 1, cursor: first.nextCursor }, user);
  assert.equal(second.items[0]?.id, "4");
  assert.equal(scans, 0);
  assert.equal(peerLookups, 1);
});

test("albums sort their messages and keep single media separate", () => {
  const grouped = groupAlbums([{ messageId: 9, groupedId: "a" }, { messageId: 8, groupedId: "a" }, { messageId: 7 }]);
  assert.equal(grouped.length, 2);
  assert.deepEqual("items" in grouped[0]! ? grouped[0]!.items.map((item) => item.messageId) : [], [8, 9]);
});

test("grid previews choose the largest bounded thumbnail, regardless of size order", () => {
  const tiny = new Api.PhotoSize({ type: "s", w: 90, h: 90, size: 4000 });
  const large = new Api.PhotoSize({ type: "x", w: 800, h: 800, size: 450000 });
  const medium = new Api.PhotoSize({ type: "m", w: 320, h: 320, size: 60000 });
  const overLimit = new Api.PhotoSize({ type: "y", w: 1600, h: 1600, size: 1500000 });
  const sizes = [large, overLimit, tiny, medium];
  assert.equal(pickBrowserImageSize(sizes, "thumb"), tiny);
  assert.equal(pickBrowserImageSize(sizes, "preview"), large);
  assert.deepEqual(browserImageSizes(sizes, "preview"), [large, medium, tiny]);
});

test("image responses identify supported bytes and reject broken thumbnails", () => {
  assert.equal(browserImageMime(Buffer.from([255, 216, 255, 217])), "image/jpeg");
  assert.equal(browserImageMime(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), "image/png");
  assert.equal(browserImageMime(Buffer.from("RIFF0000WEBP")), "image/webp");
  assert.equal(browserImageMime(Buffer.from([1, 2, 3])), null);
});

test("emoji dividers accept standard and custom emoji but reject text", () => {
  const plain = (text: string, entities?: Api.TypeMessageEntity[]) => new Api.Message({ id: 1, peerId: new Api.PeerChat({ chatId: bigInt(2) }), date: 1700000000, message: text, entities });
  assert.equal(emojiDivider(plain("😀 🎬")), "😀 🎬");
  assert.equal(emojiDivider(plain("Hello 😀")), null);
  assert.equal(emojiDivider(plain("😀 😀 😀 😀 😀 😀")), null);
  assert.equal(emojiDivider(plain("\uFFFC", [new Api.MessageEntityCustomEmoji({ offset: 0, length: 1, documentId: bigInt(42) })])), "\uFFFC");
  assert.equal(emojiDivider(plain("Hello", [new Api.MessageEntityCustomEmoji({ offset: 0, length: 5, documentId: bigInt(42) })])), null);
});

test("explicit ad labels are filtered without hiding ordinary media titles", async () => {
  assert.equal(isMarkedAdvertisement(video(1, undefined, "[AD] Watch this")), true);
  assert.equal(isMarkedAdvertisement(video(2, undefined, "Film preview\n#sponsored")), true);
  assert.equal(isMarkedAdvertisement(video(3, undefined, "ផ្សាយពាណិជ្ជកម្ម៖ ហាងថ្មី")), true);
  assert.equal(isMarkedAdvertisement(video(4, undefined, "Adventure movie trailer")), false);
  const client = { getMessages: async () => [video(12, 88, "[AD] Sponsor"), video(11, 88), video(10, undefined, "Adventure movie trailer")] };
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => client } });
  const result = await service.mediaPage("2", { type: "all", limit: 30 }, user);
  assert.deepEqual(result.items.map((item) => "items" in item ? "album" : item.messageId), [10]);
});

test("media page groups album messages from a mocked client", async () => {
  const client = { getMessages: async () => [video(10, 99), video(9, 99), video(8)] };
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => client } });
  const result = await service.mediaPage("2", { type: "all", limit: 30 }, user);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0]?.type, "album");
});

test("cached Telegram media refreshes its library badge after a file is deleted", async () => {
  const cache = new Map<string, string>();
  let inLibrary = true;
  let telegramReads = 0;
  const service = browser({
    redis: {
      get: async (key: string) => cache.get(key) ?? null,
      set: async (key: string, value: string) => { cache.set(key, value); return "OK"; },
    },
    telegram: { retry: async (run: () => Promise<unknown>) => run(),
      getMtprotoClient: async () => ({ getMessages: async () => { telegramReads++; return [video(10)]; } }) },
    index: { importedUniqueIds: async (ids: string[]) => new Set(inLibrary ? ids : []) },
  });
  const first = await service.mediaPage("2", { type: "all", limit: 30 }, user);
  const firstItem = first.items[0];
  assert.equal(firstItem && "alreadyInLibrary" in firstItem ? firstItem.alreadyInLibrary : undefined, true);
  inLibrary = false;
  const second = await service.mediaPage("2", { type: "all", limit: 30 }, user);
  const secondItem = second.items[0];
  assert.equal(secondItem && "alreadyInLibrary" in secondItem ? secondItem.alreadyInLibrary : undefined, false);
  assert.equal(telegramReads, 1);
});

test("add skips duplicate media without copying or creating a file", async () => {
  let saved = 0;
  let queued = 0;
  const client = { getMessages: async () => [video(10)] };
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => client },
    index: { findImported: async () => ({ id: "existing-file", mime: "video/mp4" }), saveMedia: async () => { saved++; } },
    queue: { enqueue: async () => { queued++; } } });
  const result = await service.add({ items: [{ chatId: "2", messageId: 10 }], mode: "reference" }, user);
  assert.equal(result.results[0]?.status, "skipped");
  assert.equal(result.results[0]?.fileId, "existing-file");
  assert.equal(saved, 0);
  assert.equal(queued, 0);
});

test("reference add records original coordinates without a transfer", async () => {
  const stored: Record<string, unknown>[] = [];
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => ({ getMessages: async () => [video(12)] }) },
    imports: { requireFolder: async () => undefined, resolveSource: async () => chat(2), ensureSource: async () => ({ id: "source-record" }) },
    index: { findImported: async () => null, saveMedia: async (args: Record<string, unknown>) => { stored.push(args); return { file: { id: "new-file" }, duplicate: false }; } } });
  const result = await service.add({ items: [{ chatId: "2", messageId: 12 }], mode: "reference" }, user);
  assert.equal(result.results[0]?.status, "added");
  assert.equal(result.results[0]?.fileId, "new-file");
  assert.equal(stored[0]?.originalChatId, "2");
  assert.equal(stored[0]?.originalMessageId, 12);
  assert.equal(stored[0]?.isReference, true);
});

test("copy add queues messages on the server and returns per-item job IDs", async () => {
  let queued: number[] = [];
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => ({ getMessages: async (_chat: unknown, input: { ids: number }) => [video(input.ids)] }) },
    index: { findImported: async () => null },
    queue: { enqueue: async (input: { messageIds: number[] }) => { queued = input.messageIds; return { id: "copy-job" }; } } });
  const result = await service.add({ items: [{ chatId: "2", messageId: 10 }, { chatId: "2", messageId: 11 }], mode: "copy" }, user);
  assert.deepEqual(queued, [10, 11]);
  assert.deepEqual(result.results.map((item) => item.jobId), ["copy-job", "copy-job"]);
});

test("video preview refuses documents without thumbnails", async () => {
  let downloads = 0;
  const service = browser({ jwt: { verifyAsync: async () => ({ sub: "user-id", ver: 1, purpose: "telegram-browser-image", kind: "thumb", chatId: "999991", messageId: 10 }) },
    db: { getRepository: () => ({ findOneBy: async () => ({ ...user, status: "active", disabledAt: null, statusUntil: null }) }) },
    permissions: { forUser: async () => ["import.run"] }, limiter: { check: async () => undefined },
    imports: { resolveSource: async () => chat(999991) },
    telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => ({ getMessages: async () => [video(10)],
      downloadMedia: async () => { downloads++; return Buffer.alloc(1024); } }) } });
  await assert.rejects(() => service.image("thumb", "999991", 10, "signed"));
  assert.equal(downloads, 0);
});

test("photo preview downloads the selected progressive size by its original index", async () => {
  const chatId = randomInt(1_000_000_000, 9_000_000_000);
  const sizes = [new Api.PhotoStrippedSize({ type: "i", bytes: Buffer.from([1, 2]) }),
    new Api.PhotoSize({ type: "m", w: 320, h: 320, size: 12000 }),
    new Api.PhotoSizeProgressive({ type: "x", w: 1280, h: 1280, sizes: [40000, 180000] })];
  const photo = new Api.Photo({ id: bigInt(90001), accessHash: bigInt(1), fileReference: Buffer.alloc(0),
    date: 1700000000, sizes, dcId: 1 } as ConstructorParameters<typeof Api.Photo>[0]);
  const message = new Api.Message({ id: 10, peerId: new Api.PeerChat({ chatId: bigInt(chatId) }), date: 1700000000,
    message: "", media: new Api.MessageMediaPhoto({ photo }) });
  let selectedIndex = -1;
  const service = browser({ jwt: { verifyAsync: async () => ({ sub: "user-id", ver: 1, purpose: "telegram-browser-image", kind: "preview", chatId: String(chatId), messageId: 10 }) },
    db: { getRepository: () => ({ findOneBy: async () => ({ ...user, status: "active", disabledAt: null, statusUntil: null }) }) },
    permissions: { forUser: async () => ["import.run"] }, limiter: { check: async () => undefined },
    imports: { resolveSource: async () => chat(chatId) },
    telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => ({ getMessages: async () => [message],
      downloadMedia: async (_media: unknown, options: { thumb: number }) => { selectedIndex = options.thumb; return Buffer.from([255, 216, 255, 217]); } }) } });
  const result = await service.image("preview", String(chatId), 10, "signed");
  assert.equal(selectedIndex, 2);
  assert.equal(result.bytes.length, 4);
});

test("photo preview falls back when the largest Telegram size is empty", async () => {
  const chatId = randomInt(1_000_000_000, 9_000_000_000);
  const sizes = [new Api.PhotoSize({ type: "m", w: 320, h: 320, size: 12000 }),
    new Api.PhotoSizeProgressive({ type: "x", w: 1280, h: 1280, sizes: [40000, 180000] })];
  const photo = new Api.Photo({ id: bigInt(90003), accessHash: bigInt(1), fileReference: Buffer.alloc(0),
    date: 1700000000, sizes, dcId: 1 } as ConstructorParameters<typeof Api.Photo>[0]);
  const message = new Api.Message({ id: 10, peerId: new Api.PeerChat({ chatId: bigInt(chatId) }), date: 1700000000,
    message: "", media: new Api.MessageMediaPhoto({ photo }) });
  const attempted: number[] = [];
  const service = browser({ jwt: { verifyAsync: async () => ({ sub: "user-id", ver: 1, purpose: "telegram-browser-image", kind: "preview", chatId: String(chatId), messageId: 10 }) },
    db: { getRepository: () => ({ findOneBy: async () => ({ ...user, status: "active", disabledAt: null, statusUntil: null }) }) },
    permissions: { forUser: async () => ["import.run"] }, limiter: { check: async () => undefined },
    imports: { resolveSource: async () => chat(chatId) },
    telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => ({ getMessages: async () => [message],
      downloadMedia: async (_media: unknown, options: { thumb: number }) => {
        attempted.push(options.thumb);
        return options.thumb === 1 ? Buffer.alloc(0) : Buffer.from([255, 216, 255, 217]);
      } }) } });
  const result = await service.image("preview", String(chatId), 10, "signed");
  assert.deepEqual(attempted, [1, 0]);
  assert.equal(result.bytes.length, 4);
});

test("empty Telegram photo previews are rejected instead of cached", async () => {
  const photo = new Api.Photo({ id: bigInt(90002), accessHash: bigInt(1), fileReference: Buffer.alloc(0), date: 1700000000,
    sizes: [new Api.PhotoSize({ type: "m", w: 320, h: 320, size: 12000 })], dcId: 1 } as ConstructorParameters<typeof Api.Photo>[0]);
  const message = new Api.Message({ id: 10, peerId: new Api.PeerChat({ chatId: bigInt(999993) }), date: 1700000000,
    message: "", media: new Api.MessageMediaPhoto({ photo }) });
  const service = browser({ jwt: { verifyAsync: async () => ({ sub: "user-id", ver: 1, purpose: "telegram-browser-image", kind: "preview", chatId: "999993", messageId: 10 }) },
    db: { getRepository: () => ({ findOneBy: async () => ({ ...user, status: "active", disabledAt: null, statusUntil: null }) }) },
    permissions: { forUser: async () => ["import.run"] }, limiter: { check: async () => undefined },
    imports: { resolveSource: async () => chat(999993) },
    telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => ({ getMessages: async () => [message],
      downloadMedia: async () => Buffer.alloc(0) }) } });
  await assert.rejects(() => service.image("preview", "999993", 10, "signed"));
});
