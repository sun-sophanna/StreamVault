import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { test } from "node:test";
import { ConfigService } from "@nestjs/config";
import { FileStatus } from "@streamvault/shared";
import bigInt from "big-integer";
import { Api, TelegramClient } from "teleproto";
import { DataSource } from "typeorm";
import { AlbumCategory, AlbumCategoryMap, AlbumEntity, AlbumItem, AlbumModel } from "../src/albums/album.entities";
import { AlbumImageVariantsQueue } from "../src/albums/album-image-variants.queue";
import { TelegramSyncService } from "../src/albums/telegram-sync.service";
import { AuditService } from "../src/audit/audit.service";
import { FileEntity } from "../src/files/file.entity";
import { UploadSession } from "../src/files/upload-session.entity";
import { SettingsService } from "../src/settings/settings.service";
import { MediaIndexService } from "../src/telegram/media-index.service";
import { TelegramImportService } from "../src/telegram/telegram-import.service";
import { TelegramService } from "../src/telegram/telegram.service";

test("Telegram sync creates one private model group and one album topic across retries", async () => {
  const group = new Api.Channel({ id: bigInt(123), accessHash: bigInt(456), title: "Amara", photo: new Api.ChatPhotoEmpty(), date: 1, megagroup: true, forum: true });
  const model = { id: "model", slug: "amara", name: { en: "Amara", km: "" }, bio: { en: "Bio", km: "" },
    contentRating: "general", telegramSyncEnabled: true, telegramChatId: null, telegramAccessHash: null,
    telegramCardMessageId: null, telegramCardFileId: null, avatarFileId: null, coverFileId: null,
    telegramFolderId: null, telegramAppliedFolderId: null, telegramArchive: true } as unknown as AlbumModel;
  const album = { id: "album", modelId: "model", slug: "golden-hour", title: { en: "Golden Hour", km: "" },
    description: { en: "Description", km: "" }, rating: "general", telegramSyncEnabled: true,
    telegramTopicId: null, telegramCardMessageId: null, telegramCardFileId: null, coverFileId: null, albumDate: null } as unknown as AlbumEntity;
  let createdGroups = 0;
  let createdTopics = 0;
  let cards = 0;
  let topicExists = true;
  let renamedGroups = 0;
  let renamedTopics = 0;
  let covers = 0;
  let folderUpdates = 0;
  const archiveFolderIds: number[] = [];
  let folder = new Api.DialogFilter({ id: 2, title: new Api.TextWithEntities({ text: "Models", entities: [] }),
    pinnedPeers: [], includePeers: [], excludePeers: [] });
  const card = new Api.Message({ id: 55, peerId: new Api.PeerChannel({ channelId: bigInt(123) }), date: 1, message: "Card" });
  const client = {
    getEntity: async () => group,
    getMessages: async () => [card],
    sendMessage: async () => { cards++; return card; },
    sendFile: async () => { covers++; return new Api.Message({ id: 66, peerId: new Api.PeerChannel({ channelId: bigInt(123) }), date: 1, message: "Cover" }); },
    editMessage: async () => card,
    invoke: async (request: unknown): Promise<unknown> => {
      if (request instanceof Api.help.GetConfig) return { captionLengthMax: 2048 };
      if (request instanceof Api.messages.GetDialogFilters) return new Api.messages.DialogFilters({ filters: [folder] });
      if (request instanceof Api.messages.UpdateDialogFilter) { folderUpdates++; folder = request.filter as Api.DialogFilter; return true; }
      if (request instanceof Api.folders.EditPeerFolders) { archiveFolderIds.push(request.folderPeers[0]!.folderId); return true; }
      if (request instanceof Api.channels.CreateChannel) {
        createdGroups++;
        assert.equal(request.megagroup, true);
        assert.equal(request.forum, true);
        return new Api.Updates({ updates: [], users: [], chats: [group], date: 1, seq: 1 });
      }
      if (request instanceof Api.channels.EditTitle) { renamedGroups++; return true; }
      if (request instanceof Api.messages.EditForumTopic) { renamedTopics++; return true; }
      if (request instanceof Api.channels.GetFullChannel) return { fullChat: { about: "Bio" } };
      if (request instanceof Api.messages.CreateForumTopic) {
        createdTopics++;
        const message = new Api.MessageService({ id: 22, peerId: new Api.PeerChannel({ channelId: bigInt(123) }),
          date: 1, action: new Api.MessageActionTopicCreate({ title: "Golden Hour", iconColor: 0 }) });
        return new Api.Updates({ updates: [new Api.UpdateNewChannelMessage({ message, pts: 1, ptsCount: 1 })],
          users: [], chats: [group], date: 1, seq: 1 });
      }
      if (request instanceof Api.messages.GetForumTopicsByID) {
        if (!topicExists) { topicExists = true; throw new Error("TOPIC_ID_INVALID"); }
        const topic = new Api.ForumTopic({ id: 22, date: 1, title: "Golden Hour", iconColor: 0, topMessage: 22,
          readInboxMaxId: 0, readOutboxMaxId: 0, unreadCount: 0, unreadMentionsCount: 0, unreadReactionsCount: 0,
          fromId: new Api.PeerUser({ userId: bigInt(1) }), peer: new Api.PeerChannel({ channelId: bigInt(123) }),
          unreadPollVotesCount: 0, notifySettings: new Api.PeerNotifySettings({}) });
        return new Api.messages.ForumTopics({ count: 1, topics: [topic], messages: [], chats: [group], users: [], pts: 1 });
      }
      return true;
    },
  } as unknown as TelegramClient;
  const modelRepo = { findOneBy: async () => model, findOneByOrFail: async () => model,
    update: async (_id: string, value: Partial<AlbumModel>) => { Object.assign(model, value); } };
  const albumRepo = { findOneBy: async () => album, findOneByOrFail: async () => album, findBy: async () => [],
    update: async (_id: string, value: Partial<AlbumEntity>) => { Object.assign(album, value); } };
  const db = { getRepository: (entity: unknown) => {
    if (entity === AlbumModel) return modelRepo;
    if (entity === AlbumEntity) return albumRepo;
    if (entity === FileEntity) return { findOneBy: async () => ({ name: "cover.jpg", size: "4", mime: "image/jpeg",
      channelId: "storage", telegramMessageId: 1, status: FileStatus.Ready }) };
    if (entity === AlbumCategoryMap || entity === AlbumCategory || entity === AlbumItem) return { findBy: async () => [] };
    throw new Error("Unexpected repository");
  } } as unknown as DataSource;
  const telegram = { getMtprotoClient: async () => client, retry: async <T>(operation: () => Promise<T>) => operation(),
    downloadRange: async () => Readable.from(Buffer.from("test")) } as unknown as TelegramService;
  const settings = { publicConfig: async () => ({ groups: { telegramSync: { enabled: true, sendAs: "document", captionLanguages: "both", syncMature: false, onDelete: "nothing" } } }) } as unknown as SettingsService;
  const config = { get: () => "http://localhost:5173", getOrThrow: () => "http://localhost:5173" } as unknown as ConfigService;
  const sync = new TelegramSyncService(db, telegram, {} as TelegramImportService, {} as MediaIndexService, settings,
    {} as AlbumImageVariantsQueue, {} as AuditService, config);
  await sync.syncModel("model");
  await sync.syncModel("model");
  await sync.syncAlbum("album");
  await sync.syncAlbum("album");
  assert.equal(createdGroups, 1);
  assert.equal(createdTopics, 1);
  assert.equal(cards, 2);
  assert.equal(model.telegramChatId, "123");
  assert.equal(album.telegramTopicId, 22);
  model.name.en = "Amara New";
  album.title.en = "Golden Hour New";
  await sync.syncModel("model");
  await sync.syncAlbum("album");
  assert.equal(renamedGroups, 1);
  assert.equal(renamedTopics, 1);
  topicExists = false;
  await sync.syncAlbum("album", null, true);
  assert.equal(createdTopics, 2);
  model.telegramFolderId = 2;
  model.coverFileId = "cover-file";
  await sync.syncModel("model");
  await sync.syncModel("model");
  assert.equal(covers, 1);
  assert.equal(model.telegramCoverFileId, "cover-file");
  assert.equal(model.telegramCoverMessageId, 66);
  assert.equal(model.telegramAppliedFolderId, 2);
  assert.equal(folderUpdates, 1);
  assert.equal(folder.includePeers.length, 1);
  assert.equal(folder.includePeers[0] instanceof Api.InputPeerChannel && folder.includePeers[0].channelId.toString(), "123");
  assert.ok(archiveFolderIds.every((id) => id === 1));
});

test("pulling a topic skips soft-removed messages and adds only new media", async () => {
  const telegramSecond = 1_700_000_000;
  const peer = new Api.Channel({ id: bigInt(123), accessHash: bigInt(456), title: "Amara", photo: new Api.ChatPhotoEmpty(), date: 1, forum: true });
  const album = { id: "album", modelId: "model", telegramTopicId: 22, telegramCardMessageId: 3,
    telegramLastPullAt: new Date(telegramSecond * 1000 + 500), coverFileId: null,
    rating: "general" } as unknown as AlbumEntity;
  const model = { id: "model", telegramChatId: "123", telegramAccessHash: "456" } as unknown as AlbumModel;
  const removed = { id: "removed", albumId: "album", fileId: "old", telegramChatId: "123", telegramMessageId: 5,
    telegramUniqueId: "document:200", telegramSoftRemoved: true, deletedAt: new Date() } as unknown as AlbumItem;
  const document = new Api.Document({ id: bigInt(100), accessHash: bigInt(200), fileReference: Buffer.alloc(0),
    date: 1, mimeType: "image/jpeg", size: bigInt(100), dcId: 1,
    attributes: [new Api.DocumentAttributeFilename({ fileName: "new.jpg" })] });
  const removedDocument = new Api.Document({ id: bigInt(200), accessHash: bigInt(300), fileReference: Buffer.alloc(0),
    date: 1, mimeType: "image/jpeg", size: bigInt(100), dcId: 1,
    attributes: [new Api.DocumentAttributeFilename({ fileName: "removed.jpg" })] });
  const message = (id: number, media?: Api.MessageMediaDocument) => new Api.Message({ id,
    peerId: new Api.PeerChannel({ channelId: bigInt(123) }), date: telegramSecond, message: "", media });
  const client = { iterMessages: async function* () {
    yield message(5);
    yield message(6, new Api.MessageMediaDocument({ document }));
    yield message(7, new Api.MessageMediaDocument({ document }));
    yield message(8, new Api.MessageMediaDocument({ document: removedDocument }));
  } } as unknown as TelegramClient;
  const created: AlbumItem[] = [];
  const itemRepo = { createQueryBuilder: () => ({ withDeleted() { return this; }, where() { return this; },
    select() { return this; }, getMany: async () => [removed], getRawOne: async () => ({ value: "-1" }) }),
    create: (value: Partial<AlbumItem>) => value, save: async (value: AlbumItem) => { created.push(value); return value; } };
  const albumRepo = { findOneBy: async () => album, update: async (_id: string, value: Partial<AlbumEntity>) => Object.assign(album, value) };
  const db = { getRepository: (entity: unknown) => {
    if (entity === AlbumEntity) return albumRepo;
    if (entity === AlbumModel) return { findOneByOrFail: async () => model };
    if (entity === AlbumItem) return itemRepo;
    if (entity === Api.Document) throw new Error("Unexpected repository");
    return { createQueryBuilder: () => ({ withDeleted() { return this; }, where() { return this; }, getMany: async () => [] }) };
  } } as unknown as DataSource;
  const imports = { resolveSource: async () => peer, ensureSource: async () => ({ id: "channel" }) } as unknown as TelegramImportService;
  const index = { saveMedia: async () => ({ file: { id: "new-file", thumbnailFileId: null }, duplicate: false }) } as unknown as MediaIndexService;
  const telegram = { getMtprotoClient: async () => client } as unknown as TelegramService;
  const variants = { enqueue: async () => undefined } as unknown as AlbumImageVariantsQueue;
  const audit = { record: async () => undefined } as unknown as AuditService;
  const sync = new TelegramSyncService(db, telegram, imports, index, {} as SettingsService, variants, audit, {} as ConfigService);
  const result = await sync.pull("album", "admin");
  assert.deepEqual(result, { added: 1, skipped: 3, failed: 0 });
  assert.equal(created.length, 1);
  assert.equal(created[0]?.telegramMessageId, 6);
  assert.equal(created[0]?.telegramTopicId, 22);
  assert.equal(album.coverFileId, "new-file");
});

test("disabled album sync leaves the existing storage flow untouched", async () => {
  const album = { id: "album", telegramSyncEnabled: false, rating: "general" } as AlbumEntity;
  const db = { getRepository: () => ({ findOneBy: async () => album }) } as unknown as DataSource;
  const settings = { publicConfig: async () => ({ groups: { telegramSync: { enabled: false } } }) } as unknown as SettingsService;
  const sync = new TelegramSyncService(db, {} as TelegramService, {} as TelegramImportService, {} as MediaIndexService,
    settings, {} as AlbumImageVariantsQueue, {} as AuditService, {} as ConfigService);
  await sync.syncAlbum("album");
  assert.equal(album.telegramSyncEnabled, false);
});

test("media mode sends one Telegram album and skips items already in the topic", async () => {
  const album = { id: "album", modelId: "model", telegramTopicId: 22 } as AlbumEntity;
  const model = { id: "model", telegramChatId: "123", telegramAccessHash: "456" } as AlbumModel;
  const items = [1, 2, 3].map((number) => ({ id: String(number), albumId: "album", fileId: `file-${number}`,
    kind: "image", telegramChatId: number === 3 ? "123" : null, telegramTopicId: number === 3 ? 22 : null,
    telegramMessageId: number === 3 ? 33 : null, variant320FileId: "ready" })) as AlbumItem[];
  const file = { name: "image.jpg", size: "4", status: FileStatus.Ready, channelId: "storage", telegramMessageId: 1,
    mime: "image/jpeg", thumbnailFileId: null, width: 10, height: 10, durationSec: null } as FileEntity;
  const updates: Array<{ id: string; value: Partial<AlbumItem> }> = [];
  const itemRepo = { findOneBy: async ({ id }: { id: string }) => items.find((item) => item.id === id),
    update: async (id: string, value: Partial<AlbumItem>) => { updates.push({ id, value }); } };
  const db = { getRepository: (entity: unknown) => {
    if (entity === AlbumEntity) return { findOneByOrFail: async () => album };
    if (entity === AlbumModel) return { findOneByOrFail: async () => model };
    if (entity === AlbumItem) return itemRepo;
    if (entity === FileEntity) return { findOneBy: async () => file, update: async () => undefined };
    if (entity === UploadSession) return { existsBy: async () => false };
    throw new Error("Unexpected repository");
  } } as unknown as DataSource;
  const document = new Api.Document({ id: bigInt(100), accessHash: bigInt(200), fileReference: Buffer.alloc(0),
    date: 1, mimeType: "image/jpeg", size: bigInt(4), dcId: 1,
    attributes: [new Api.DocumentAttributeFilename({ fileName: "image.jpg" })] });
  let batches = 0;
  let sentMessages: Api.Message[] = [];
  const client = { sendFile: async (_peer: unknown, options: { file: unknown; forceDocument: boolean; replyTo: number }) => {
    batches++;
    assert.ok(Array.isArray(options.file));
    assert.equal(options.file.length, 2);
    assert.equal(options.forceDocument, false);
    assert.equal(options.replyTo, 22);
    sentMessages = [1, 2].map((number) => new Api.Message({ id: number, peerId: new Api.PeerChannel({ channelId: bigInt(123) }),
      date: 1, message: "", media: new Api.MessageMediaDocument({ document }),
      replyTo: new Api.MessageReplyHeader({ replyToMsgId: 22 }) }));
    return sentMessages;
  }, getMessages: async () => sentMessages } as unknown as TelegramClient;
  const telegram = { getMtprotoClient: async () => client, retry: async <T>(operation: () => Promise<T>) => operation(),
    downloadRange: async () => Readable.from(Buffer.from("test")) } as unknown as TelegramService;
  const imports = { resolveSource: async () => ({}), ensureSource: async () => ({ id: "123" }) } as unknown as TelegramImportService;
  const index = { saveMedia: async ({ messageId, forceNewReference }: { messageId: number; forceNewReference: boolean }) => {
    assert.equal(forceNewReference, true);
    return { file: { id: `copied-${messageId}` } };
  } } as unknown as MediaIndexService;
  const settings = { publicConfig: async () => ({ groups: { telegramSync: { sendAs: "media" } } }) } as unknown as SettingsService;
  const sync = new TelegramSyncService(db, telegram, imports, index, settings, { enqueue: async () => undefined } as unknown as AlbumImageVariantsQueue,
    {} as AuditService, {} as ConfigService);
  sync.syncAlbum = async () => undefined;
  assert.deepEqual(await sync.uploadItemsToTopic("album", ["1", "2", "3"], null), { added: 2, skipped: 1 });
  assert.equal(batches, 1);
  assert.deepEqual(updates.map(({ id }) => id), ["1", "2"]);
  assert.ok(updates.every(({ value }) => value.telegramTopicId === 22));
});

test("album deletion removes its topic and item deletion removes its message", async () => {
  const model = { telegramChatId: "123", telegramAccessHash: "456" } as AlbumModel;
  const album = { telegramTopicId: 22, telegramCardMessageId: 23 } as AlbumEntity;
  const item = { fileId: "file", telegramChatId: "123", telegramMessageId: 24 } as AlbumItem;
  const deletedMessages: number[] = [];
  const deletedTopics: number[] = [];
  const message = new Api.Message({ id: 24, peerId: new Api.PeerChannel({ channelId: bigInt(123) }), date: 1, message: "" });
  const client = { getMessages: async () => [message],
    deleteMessages: async (_peer: unknown, ids: number[]) => { deletedMessages.push(...ids); },
    invoke: async (request: unknown) => {
      if (request instanceof Api.messages.DeleteTopicHistory) deletedTopics.push(Number(request.topMsgId));
      return true;
    } } as unknown as TelegramClient;
  const telegram = { getMtprotoClient: async () => client,
    retry: async <T>(operation: () => Promise<T>) => operation() } as unknown as TelegramService;
  const sync = new TelegramSyncService({} as DataSource, telegram, {} as TelegramImportService,
    {} as MediaIndexService, {} as SettingsService, {} as AlbumImageVariantsQueue,
    {} as AuditService, {} as ConfigService);
  await sync.deleteItemMessage(album, item, model);
  await sync.deleteAlbumTopic(album, model);
  assert.deepEqual(deletedMessages, [24]);
  assert.deepEqual(deletedTopics, [22]);
});

test("moving a device upload from General into its topic removes the old copy", async () => {
  const album = { id: "album", modelId: "model", telegramTopicId: 22,
    coverFileId: "source" } as AlbumEntity;
  const model = { id: "model", telegramChatId: "123", telegramAccessHash: "456" } as AlbumModel;
  const item = { id: "item", albumId: "album", fileId: "source", kind: "image",
    telegramChatId: "123", telegramTopicId: null, telegramMessageId: 8 } as AlbumItem;
  const file = { id: "source", name: "photo.jpg", size: "4", mime: "image/jpeg", status: FileStatus.Ready,
    channelId: "group", telegramMessageId: 8, thumbnailFileId: null } as FileEntity;
  const document = new Api.Document({ id: bigInt(100), accessHash: bigInt(200), fileReference: Buffer.alloc(0),
    date: 1, mimeType: "image/jpeg", size: bigInt(4), dcId: 1,
    attributes: [new Api.DocumentAttributeFilename({ fileName: "photo.jpg" })] });
  const sent = new Api.Message({ id: 30, peerId: new Api.PeerChannel({ channelId: bigInt(123) }), date: 1,
    message: "", media: new Api.MessageMediaDocument({ document }),
    replyTo: new Api.MessageReplyHeader({ replyToMsgId: 22 }) });
  const removed: number[] = [];
  const hidden: string[] = [];
  const client = { sendFile: async () => sent, getMessages: async (_peer: unknown, value: { ids: number | number[] }) =>
    value.ids === 8 ? [new Api.Message({ id: 8, peerId: new Api.PeerChannel({ channelId: bigInt(123) }), date: 1, message: "" })] : [sent] } as unknown as TelegramClient;
  const albumRepo = { findOneByOrFail: async () => album, update: async (_id: string, value: Partial<AlbumEntity>) => Object.assign(album, value),
    existsBy: async () => false };
  const itemRepo = { findOneBy: async () => item, update: async (_id: string, value: Partial<AlbumItem>) => Object.assign(item, value),
    existsBy: async () => false };
  const fileRepo = { findOneBy: async () => file, update: async () => undefined,
    softDelete: async (id: string) => { hidden.push(id); } };
  const db = { getRepository: (entity: unknown) => entity === AlbumEntity ? albumRepo :
    entity === AlbumModel ? { findOneByOrFail: async () => model, existsBy: async () => false } :
      entity === AlbumItem ? itemRepo : entity === FileEntity ? fileRepo :
        entity === UploadSession ? { existsBy: async () => true } :
          entity === AlbumCategory ? { existsBy: async () => false } : { },
  query: async () => [{ used: false }] } as unknown as DataSource;
  const telegram = { getMtprotoClient: async () => client,
    retry: async <T>(operation: () => Promise<T>) => operation(),
    downloadRange: async () => Readable.from(Buffer.from("test")),
    deleteMessage: async (_channel: string, id: number) => { removed.push(id); } } as unknown as TelegramService;
  const imports = { resolveSource: async () => ({}), ensureSource: async () => ({ id: "group" }) } as unknown as TelegramImportService;
  const index = { saveMedia: async () => ({ file: { id: "topic-copy" } }) } as unknown as MediaIndexService;
  const settings = { publicConfig: async () => ({ groups: { telegramSync: { sendAs: "document" } } }) } as unknown as SettingsService;
  const sync = new TelegramSyncService(db, telegram, imports, index, settings,
    { enqueue: async () => undefined } as unknown as AlbumImageVariantsQueue,
    {} as AuditService, {} as ConfigService);
  sync.syncAlbum = async () => undefined;
  assert.deepEqual(await sync.uploadItemsToTopic("album", ["item"], null), { added: 1, skipped: 0 });
  assert.deepEqual(removed, [8]);
  assert.deepEqual(hidden, ["source"]);
  assert.equal(item.fileId, "topic-copy");
  assert.equal(album.coverFileId, "topic-copy");
});
