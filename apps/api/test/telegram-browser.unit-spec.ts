import assert from "node:assert/strict";
import { test } from "node:test";
import bigInt from "big-integer";
import { Api } from "teleproto";
import { TelegramBrowserService } from "../src/telegram-browser/telegram-browser.service";
import { emojiDivider, groupAlbums, matchesFolder } from "../src/telegram-browser/browser-utils";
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
    index: { alreadyImported: async () => false, findImported: async () => null },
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
  assert.equal(JSON.stringify(result).includes("phone"), false);
});

test("chat cursor continues after the last emitted dialog", async () => {
  const dialogs = [2, 4].map((id) => ({ entity: chat(id), id: bigInt(-id), date: 1700000000 - id, message: { id }, unreadCount: 0,
    archived: false, dialog: { notifySettings: null } }));
  const client = { getDialogs: async (options: { offsetId?: number }) => options.offsetId ? dialogs.slice(1) : dialogs };
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => client } });
  const first = await service.chats("all", { limit: 1 }, user);
  assert.equal(first.items.length, 1);
  assert.ok(first.nextCursor);
  const second = await service.chats("all", { limit: 1, cursor: first.nextCursor }, user);
  assert.equal(second.items[0]?.id, "4");
});

test("albums sort their messages and keep single media separate", () => {
  const grouped = groupAlbums([{ messageId: 9, groupedId: "a" }, { messageId: 8, groupedId: "a" }, { messageId: 7 }]);
  assert.equal(grouped.length, 2);
  assert.deepEqual("items" in grouped[0]! ? grouped[0]!.items.map((item) => item.messageId) : [], [8, 9]);
});

test("emoji dividers accept standard and custom emoji but reject text", () => {
  const plain = (text: string, entities?: Api.TypeMessageEntity[]) => new Api.Message({ id: 1, peerId: new Api.PeerChat({ chatId: bigInt(2) }), date: 1700000000, message: text, entities });
  assert.equal(emojiDivider(plain("😀 🎬")), "😀 🎬");
  assert.equal(emojiDivider(plain("Hello 😀")), null);
  assert.equal(emojiDivider(plain("😀 😀 😀 😀 😀 😀")), null);
  assert.equal(emojiDivider(plain("\uFFFC", [new Api.MessageEntityCustomEmoji({ offset: 0, length: 1, documentId: bigInt(42) })])), "\uFFFC");
  assert.equal(emojiDivider(plain("Hello", [new Api.MessageEntityCustomEmoji({ offset: 0, length: 5, documentId: bigInt(42) })])), null);
});

test("media page groups album messages from a mocked client", async () => {
  const client = { getMessages: async () => [video(10, 99), video(9, 99), video(8)] };
  const service = browser({ telegram: { retry: async (run: () => Promise<unknown>) => run(), getMtprotoClient: async () => client } });
  const result = await service.mediaPage("2", { type: "all", limit: 30 }, user);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0]?.type, "album");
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
