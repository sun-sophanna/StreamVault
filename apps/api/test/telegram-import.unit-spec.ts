import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigService } from "@nestjs/config";
import bigInt from "big-integer";
import { Api } from "teleproto";
import { FileSource, FileStatus } from "@streamvault/shared";
import { DataSource, Repository } from "typeorm";
import { FileEntity } from "../src/files/file.entity";
import { FilesService } from "../src/files/files.service";
import { Folder } from "../src/files/folder.entity";
import { TransferQueue } from "../src/files/transfer.queue";
import { JobTrackerService } from "../src/jobs/job-tracker.service";
import { UploadSession } from "../src/files/upload-session.entity";
import {
  MediaIndexService,
  TelegramMedia,
} from "../src/telegram/media-index.service";
import { TelegramBotService } from "../src/telegram/telegram-bot.service";
import { TelegramChannel } from "../src/telegram/telegram-channel.entity";
import { TelegramLinkService } from "../src/telegram/telegram-link.service";
import { ImportMode } from "../src/telegram/telegram-import.dto";
import { TelegramImportQueue } from "../src/telegram/telegram-import.queue";
import { TelegramImportService } from "../src/telegram/telegram-import.service";
import { TelegramService } from "../src/telegram/telegram.service";
import { User } from "../src/users/user.entity";

const media: TelegramMedia = {
  type: "video",
  fileName: "film.mp4",
  size: 123,
  mime: "video/mp4",
  uniqueId: "unique-film",
  durationSec: 12,
};

test("bot forwarding copies once, recognizes duplicates, and summarizes albums", async () => {
  let copied = 0;
  let saved = 0;
  let duplicate = false;
  const index = {
    findDuplicate: async () => (duplicate ? { id: "existing" } : null),
    saveMedia: async (args: {
      source: FileSource;
      originalMessageId: number;
    }) => {
      saved++;
      assert.equal(args.source, FileSource.Forward);
      assert.equal(args.originalMessageId, 7);
      return { duplicate: false, file: { id: "saved" } };
    },
  } as unknown as MediaIndexService;
  const telegram = {
    pickChannel: async () => ({ id: "storage", telegramChannelId: "-100123" }),
    hasMtprotoCredentials: () => false,
    markSystemMessage: () => undefined,
  } as unknown as TelegramService;
  const bot = new TelegramBotService(
    new ConfigService({}),
    {} as TelegramLinkService,
    index,
    telegram,
    {} as DataSource,
  );
  const copy = async () => {
    copied++;
    return 55;
  };
  const remove = async () => {
    throw new Error("Unexpected duplicate cleanup");
  };
  assert.equal(
    await bot.processForward("user", "chat", 7, media, copy, remove),
    "saved",
  );
  duplicate = true;
  assert.equal(
    await bot.processForward("user", "chat", 7, media, copy, remove),
    "duplicate",
  );
  assert.equal(copied, 1);
  assert.equal(saved, 1);

  const replies: string[] = [];
  const reply = async (text: string) => {
    replies.push(text);
  };
  bot.recordAlbum("chat:album", true, reply);
  bot.recordAlbum("chat:album", false, reply);
  await new Promise((resolve) => setTimeout(resolve, 1300));
  assert.deepEqual(replies, ["Album: 1 saved, 1 already imported."]);
  await bot.onModuleDestroy();
});

test("reference import stores source coordinates and file deletion preserves Telegram media", async () => {
  let stored: Partial<FileEntity> | undefined;
  const filesRepository = {
    findOneBy: async () => null,
    create: (value: Partial<FileEntity>) => value,
    save: async (value: Partial<FileEntity>) => {
      stored = value;
      return { id: "file", ...value };
    },
    delete: async () => ({ affected: 1 }),
  } as unknown as Repository<FileEntity>;
  const foldersRepository = {
    existsBy: async () => true,
  } as unknown as Repository<Folder>;
  const mediaIndex = new MediaIndexService(
    filesRepository,
    foldersRepository,
    {} as Repository<User>,
    {
      increment: async () => ({ affected: 1 }),
    } as unknown as Repository<TelegramChannel>,
  );
  const result = await mediaIndex.saveMedia({
    channelId: "source-channel",
    messageId: 88,
    media,
    source: FileSource.Import,
    folderId: "folder",
    originalChatId: "source-chat",
    originalMessageId: 88,
    isReference: true,
  });
  assert.equal(result.duplicate, false);
  assert.equal(stored?.source, FileSource.Import);
  assert.equal(stored?.originalChatId, "source-chat");
  assert.equal(stored?.telegramMessageId, 88);
  assert.equal(stored?.isReference, true);

  const fileService = new FilesService(
    {
      findOneBy: async () => ({
        id: "file",
        status: FileStatus.Ready,
        channelId: "source-channel",
        telegramMessageId: 88,
        isReference: true,
      }),
      softDelete: async () => ({ affected: 1 }),
    } as unknown as Repository<FileEntity>,
    foldersRepository,
    { findOneBy: async () => null } as unknown as Repository<UploadSession>,
    {} as TransferQueue,
  );
  await fileService.delete("file");
});

test("topic copies keep their own message when Telegram reuses a media ID", async () => {
  let stored: Partial<FileEntity> | undefined;
  const files = { findOneBy: async () => ({ id: "general", telegramMessageId: 1 }),
    create: (value: Partial<FileEntity>) => value,
    save: async (value: Partial<FileEntity>) => { stored = value; return { id: "topic", ...value }; } } as unknown as Repository<FileEntity>;
  const index = new MediaIndexService(files, {} as Repository<Folder>, {} as Repository<User>,
    {} as Repository<TelegramChannel>);
  const result = await index.saveMedia({ channelId: "group", messageId: 42, media,
    source: FileSource.Upload, folderId: null, isReference: true, forceNewReference: true });
  assert.equal(result.file.id, "topic");
  assert.equal(stored?.telegramMessageId, 42);
  assert.equal(stored?.telegramUniqueId, null);
});

test("a deleted Telegram file can be selected and imported again", async () => {
  const active: FileEntity[] = [];
  const filesRepository = {
    existsBy: async ({ telegramUniqueId }: { telegramUniqueId: string }) =>
      active.some((file) => file.telegramUniqueId === telegramUniqueId),
    find: async () => active,
    findOneBy: async ({ channelId, telegramUniqueId }: { channelId?: string; telegramUniqueId: string }) =>
      active.find((file) => file.telegramUniqueId === telegramUniqueId && (!channelId || file.channelId === channelId)) ?? null,
    create: (value: Partial<FileEntity>) => value,
    save: async (value: Partial<FileEntity>) => {
      const file = { ...value, id: "replacement-file" } as FileEntity;
      active.push(file);
      return file;
    },
  } as unknown as Repository<FileEntity>;
  const index = new MediaIndexService(
    filesRepository,
    { existsBy: async () => true } as unknown as Repository<Folder>,
    {} as Repository<User>,
    {} as Repository<TelegramChannel>,
  );
  assert.equal(await index.alreadyImported(media.uniqueId), false);
  assert.equal(await index.findImported(media.uniqueId), null);
  assert.deepEqual([...await index.importedUniqueIds([media.uniqueId])], []);
  const result = await index.saveMedia({
    channelId: "source-channel", messageId: 88, media,
    source: FileSource.Import, folderId: "folder", isReference: true,
  });
  assert.equal(result.duplicate, false);
  assert.equal(result.file.id, "replacement-file");
  assert.equal(await index.alreadyImported(media.uniqueId), true);
});

function videoMessage(id: number): Api.Message {
  return new Api.Message({
    id,
    peerId: new Api.PeerChat({ chatId: bigInt(100) }),
    date: 1700000000,
    message: "Existing caption",
    media: new Api.MessageMediaDocument({
      document: new Api.Document({
        id: bigInt(500),
        accessHash: bigInt(600),
        fileReference: Buffer.alloc(0),
        date: 1700000000,
        mimeType: "video/mp4",
        size: bigInt(123),
        dcId: 1,
        attributes: [
          new Api.DocumentAttributeFilename({ fileName: "film.mp4" }),
        ],
      }),
    }),
  });
}

test("album uploads target the selected forum topic and preserve original quality", async () => {
  const chat = new Api.Channel({
    id: bigInt(123),
    accessHash: bigInt(1),
    title: "Forum",
    forum: true,
  } as ConstructorParameters<typeof Api.Channel>[0]);
  let destination: unknown;
  let options: Record<string, unknown> | undefined;
  const uploaded = videoMessage(99);
  uploaded.replyTo = new Api.MessageReplyHeader({ replyToMsgId: 7 });
  const client = {
    getEntity: async () => chat,
    sendFile: async (entity: unknown, value: Record<string, unknown>) => {
      destination = entity;
      options = value;
      return uploaded;
    },
    getMessages: async () => [uploaded],
  };
  const telegram = {
    getMtprotoClient: async () => client,
    retry: async <T>(operation: () => Promise<T>) => operation(),
  } as unknown as TelegramService;
  const channel = { id: "source", telegramChannelId: "123" } as TelegramChannel;
  const service = new TelegramImportService(
    telegram,
    {} as MediaIndexService,
    {
      findOneBy: async () => channel,
    } as unknown as Repository<TelegramChannel>,
    {} as Repository<Folder>,
  );
  const result = await service.uploadToChat(
    "123",
    "/tmp/example.mp4",
    "example.mp4",
    123,
    true,
    7,
  );
  assert.equal(destination, chat);
  assert.equal(options?.forceDocument, true);
  assert.equal(options?.replyTo, 7);
  assert.equal(options?.topMsgId, 7);
  assert.equal(result.messageId, 99);
  assert.equal(result.channel.id, "source");
});

test("a misplaced forum upload is removed instead of being kept in General", async () => {
  const chat = new Api.Channel({ id: bigInt(123), accessHash: bigInt(1), title: "Forum", forum: true } as ConstructorParameters<typeof Api.Channel>[0]);
  const removed: number[] = [];
  const client = { getEntity: async () => chat, sendFile: async () => videoMessage(99),
    getMessages: async () => [videoMessage(99)],
    deleteMessages: async (_peer: unknown, ids: number[]) => { removed.push(...ids); } };
  const telegram = { getMtprotoClient: async () => client,
    retry: async <T>(operation: () => Promise<T>) => operation() } as unknown as TelegramService;
  const service = new TelegramImportService(telegram, {} as MediaIndexService,
    {} as Repository<TelegramChannel>, {} as Repository<Folder>);
  await assert.rejects(() => service.uploadToChat("123", "/tmp/example.mp4", "example.mp4", 123, true, 7));
  assert.deepEqual(removed, [99]);
});

test("MTProto scan reports media without saving and import jobs copy or reference it", async () => {
  const source = new Api.Chat({
    id: bigInt(100),
    title: "Existing media",
  } as unknown as ConstructorParameters<typeof Api.Chat>[0]);
  const saved: Array<{
    channelId: string;
    messageId: number;
    originalMessageId?: number | null;
  }> = [];
  let forwards = 0;
  let duplicate = false;
  const client = {
    getEntity: async () => source,
    invoke: async () => new Api.ChatInviteAlready({ chat: source }),
    getMessages: async () => [videoMessage(8)],
    iterMessages: async function* () {
      yield videoMessage(8);
    },
    forwardMessages: async () => {
      forwards++;
      return [videoMessage(108)];
    },
  };
  const telegram = {
    getMtprotoClient: async () => client,
    retry: <T>(operation: () => Promise<T>) => operation(),
    pickChannel: async () => ({ id: "storage", telegramChannelId: "-100999" }),
    resolveEntity: async () => source,
    markSystemMessage: () => undefined,
  } as unknown as TelegramService;
  const index = {
    alreadyImported: async () => duplicate,
    saveMedia: async (args: {
      channelId: string;
      messageId: number;
      originalMessageId?: number | null;
    }) => {
      saved.push(args);
      return { duplicate: false, file: { id: "file" } };
    },
  } as unknown as MediaIndexService;
  const imports = new TelegramImportService(
    telegram,
    index,
    {
      findOneBy: async () => null,
      create: (value: unknown) => value,
      save: async () => ({ id: "source-channel" }),
    } as unknown as Repository<TelegramChannel>,
    { existsBy: async () => true } as unknown as Repository<Folder>,
  );
  const scan = await imports.scan({ source: "existing", limit: 10 });
  assert.equal(scan.items.length, 1);
  assert.equal(scan.items[0]?.fileName, "film.mp4");
  assert.equal(scan.items[0]?.alreadyImported, false);
  assert.equal(saved.length, 0);
  const invited = await imports.resolveSource("https://t.me/+examplehash");
  assert.equal(invited, source);

  const queue = new TelegramImportQueue(
    new ConfigService({ DATABASE_URL: "postgres://local/test" }),
    telegram,
    imports,
    index,
    {
      register: async () => undefined,
      track: async () => undefined,
    } as unknown as JobTrackerService,
  );
  const progress: unknown[] = [];
  const makeJob = (mode: ImportMode) =>
    ({
      data: {
        source: "existing",
        messageIds: [8],
        folderId: "folder",
        mode,
        userId: "user",
      },
      updateProgress: async (value: unknown) => {
        progress.push(value);
      },
    }) as unknown as Parameters<TelegramImportQueue["process"]>[0];
  const copied = await queue.process(makeJob(ImportMode.Copy));
  assert.equal(copied.imported, 1);
  assert.equal(forwards, 1);
  assert.equal(saved[0]?.channelId, "storage");
  assert.equal(saved[0]?.messageId, 108);
  assert.equal(saved[0]?.originalMessageId, 8);

  const referenced = await queue.process(makeJob(ImportMode.Reference));
  assert.equal(referenced.imported, 1);
  assert.equal(forwards, 1);
  assert.equal(saved[1]?.channelId, "source-channel");
  assert.equal(saved[1]?.messageId, 8);

  duplicate = true;
  const skipped = await queue.process(makeJob(ImportMode.Copy));
  assert.equal(skipped.skipped, 1);
  assert.equal(forwards, 1);
  assert.equal(progress.length, 6);
});
