import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { after, before, test } from "node:test";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { FileSource, FileStatus, UserRole } from "@streamvault/shared";
import request from "supertest";
import { DataSource } from "typeorm";
import { configureApp } from "../src/configure-app";
import { TelegramChannel } from "../src/telegram/telegram-channel.entity";
import { TelegramService } from "../src/telegram/telegram.service";
import { FileEntity } from "../src/files/file.entity";
import { User } from "../src/users/user.entity";
import sharp from "sharp";
import { disposableDatabaseUrl } from "./disposable-database";

let app: INestApplication;
let adminDatabase: DataSource;
let databaseName: string;
let uploadDirectory: string;
let channelId: string;
const uploaded: Buffer[] = [];
const deleted: number[] = [];

before(async () => {
  const baseUrl = disposableDatabaseUrl();
  databaseName = `streamvault_files_${randomUUID().replaceAll("-", "")}`;
  const adminUrl = new URL(baseUrl);
  adminUrl.pathname = "/postgres";
  adminDatabase = new DataSource({
    type: "postgres",
    url: adminUrl.toString(),
  });
  await adminDatabase.initialize();
  await adminDatabase.query(`CREATE DATABASE "${databaseName}"`);
  baseUrl.pathname = `/${databaseName}`;
  process.env.DATABASE_URL = baseUrl.toString();
  process.env.REDIS_URL ??= "redis://localhost:6379";
  process.env.JWT_ACCESS_SECRET =
    "files-e2e-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET =
    "files-e2e-refresh-secret-at-least-32-characters";
  process.env.JWT_ACCESS_TTL = "900";
  process.env.JWT_REFRESH_TTL = "604800";
  process.env.NODE_ENV = "test";
  uploadDirectory = join(tmpdir(), databaseName);
  process.env.UPLOAD_TMP_DIR = uploadDirectory;
  const { AppModule } = await import("../src/app.module");
  const telegram = {
    pickChannel: async () => ({ id: channelId }),
    uploadStream: async (_channel: string, stream: Readable) => {
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(Buffer.from(chunk));
      uploaded.push(Buffer.concat(chunks));
      return 4242;
    },
    deleteMessage: async (_channel: string, messageId: number) => {
      deleted.push(messageId);
    },
    downloadRange: async (
      _channel: string,
      _messageId: number,
      start: number,
      end: number,
    ) => Readable.from([Buffer.from("hello world").subarray(start, end + 1)]),
    downloadThumbnail: async () => Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
  };
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(TelegramService)
    .useValue(telegram)
    .compile();
  app = module.createNestApplication();
  configureApp(app);
  await app.get(DataSource).runMigrations();
  await app.init();
  const channel = await app
    .get(DataSource)
    .getRepository(TelegramChannel)
    .save({
      telegramChannelId: "999999999",
      accessHash: null,
      title: "Mock storage",
      isActive: true,
    });
  channelId = channel.id;
});

after(async () => {
  if (app) await app.close();
  if (adminDatabase?.isInitialized) {
    await adminDatabase.query(
      `DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`,
    );
    await adminDatabase.destroy();
  }
  if (uploadDirectory)
    await rm(uploadDirectory, { recursive: true, force: true });
});

test("soft-deleted Telegram media can be added to the same channel again", async () => {
  const files = app.get(DataSource).getRepository(FileEntity);
  const uniqueId = `reimport-${randomUUID()}`;
  const first = await files.save(files.create({
    name: "telegram-photo.jpg", size: "100", mime: "image/jpeg",
    status: FileStatus.Ready, source: FileSource.Import,
    channelId, telegramMessageId: 101, telegramUniqueId: uniqueId,
    isReference: true,
  }));
  await files.softDelete(first.id);
  const replacement = await files.save(files.create({
    name: "telegram-photo.jpg", size: "100", mime: "image/jpeg",
    status: FileStatus.Ready, source: FileSource.Import,
    channelId, telegramMessageId: 101, telegramUniqueId: uniqueId,
    isReference: true,
  }));
  assert.notEqual(replacement.id, first.id);
  assert.equal(await files.countBy({ telegramUniqueId: uniqueId }), 1);
  await files.delete([first.id, replacement.id]);
});

test("folder, resumable upload, search, bulk actions, and role protection", async () => {
  const server = app.getHttpServer();
  const admin = await request(server)
    .post("/auth/register")
    .send({ email: "files-admin@example.com", password: "password-123" })
    .expect(201);
  const editor = await request(server)
    .post("/auth/register")
    .send({ email: "files-editor@example.com", password: "password-123" })
    .expect(201);
  const viewer = await request(server)
    .post("/auth/register")
    .send({ email: "files-viewer@example.com", password: "password-123" })
    .expect(201);
  await app
    .get(DataSource)
    .getRepository(User)
    .update(editor.body.user.id, { role: UserRole.Editor });
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  await request(server)
    .get("/folders")
    .set(auth(viewer.body.accessToken))
    .expect(403);
  const root = await request(server)
    .post("/folders")
    .set(auth(admin.body.accessToken))
    .send({ name: "Movies" })
    .expect(201);
  const child = await request(server)
    .post("/folders")
    .set(auth(editor.body.accessToken))
    .send({ name: "Action", parentId: root.body.id })
    .expect(201);
  const roots = await request(server)
    .get("/folders")
    .set(auth(admin.body.accessToken))
    .expect(200);
  assert.equal(roots.body.length, 1);
  const tree = await request(server)
    .get("/folders?all=true")
    .set(auth(admin.body.accessToken))
    .expect(200);
  assert.equal(tree.body.length, 2);
  await request(server)
    .patch(`/folders/${root.body.id}`)
    .set(auth(admin.body.accessToken))
    .send({ parentId: child.body.id })
    .expect(400);
  await request(server)
    .delete(`/folders/${root.body.id}`)
    .set(auth(admin.body.accessToken))
    .expect(409);

  await request(server)
    .post("/uploads")
    .set(auth(admin.body.accessToken))
    .send({
      name: "too-big.mp4",
      size: 2 * 1024 * 1024 * 1024 + 1,
      mime: "video/mp4",
    })
    .expect(400);
  const abandoned = await request(server)
    .post("/uploads")
    .set(auth(admin.body.accessToken))
    .send({ name: "abandoned.mp4", size: 11, mime: "video/mp4" })
    .expect(201);
  await request(server)
    .delete(`/uploads/${abandoned.body.id}`)
    .set(auth(admin.body.accessToken))
    .expect(204);
  await request(server)
    .get(`/uploads/${abandoned.body.id}`)
    .set(auth(admin.body.accessToken))
    .expect(404);
  const session = await request(server)
    .post("/uploads")
    .set(auth(editor.body.accessToken))
    .send({
      name: "Sample.mp4",
      size: 11,
      mime: "video/mp4",
      folderId: child.body.id,
    })
    .expect(201);
  assert.equal(session.body.receivedBytes, 0);
  await request(server)
    .patch(`/uploads/${session.body.id}`)
    .set(auth(editor.body.accessToken))
    .set("Content-Type", "application/octet-stream")
    .set("Content-Range", "bytes 0-4/11")
    .send(Buffer.from("hello"))
    .expect(200);
  const resume = await request(server)
    .get(`/uploads/${session.body.id}`)
    .set(auth(editor.body.accessToken))
    .expect(200);
  assert.equal(resume.body.receivedBytes, 5);
  await request(server)
    .patch(`/uploads/${session.body.id}`)
    .set(auth(editor.body.accessToken))
    .set("Content-Type", "application/octet-stream")
    .set("Content-Range", "bytes 0-4/11")
    .send(Buffer.from("hello"))
    .expect(409);
  await request(server)
    .patch(`/uploads/${session.body.id}`)
    .set(auth(editor.body.accessToken))
    .set("Content-Type", "application/octet-stream")
    .set("Content-Range", "bytes 5-10/11")
    .send(Buffer.from(" world"))
    .expect(200);
  const completed = await request(server)
    .post(`/uploads/${session.body.id}/complete`)
    .set(auth(editor.body.accessToken))
    .expect(202);
  assert.equal(completed.body.status, FileStatus.Uploading);

  let file:
    | {
        id: string;
        status: FileStatus;
        checksum: string;
        telegramMessageId: number;
      }
    | undefined;
  for (let attempt = 0; attempt < 40; attempt++) {
    const result = await request(server)
      .get(
        "/files?folderId=" +
          child.body.id +
          "&q=sample&type=video&page=1&limit=1&sort=name:asc",
      )
      .set(auth(admin.body.accessToken))
      .expect(200);
    file = result.body.items[0];
    if (file?.status === FileStatus.Ready) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(file);
  assert.equal(file.status, FileStatus.Ready);
  const detail = await request(server)
    .get(`/files/${file.id}`)
    .set(auth(admin.body.accessToken))
    .expect(200);
  assert.equal(detail.body.id, file.id);
  assert.equal(file.telegramMessageId, 4242);
  const audit = await request(server)
    .get("/admin/audit")
    .set(auth(admin.body.accessToken))
    .expect(200);
  assert.ok(
    audit.body.some(
      (entry: { action: string; actorId: string; targetId: string }) =>
        entry.action === "file.upload" &&
        entry.actorId === editor.body.user.id &&
        entry.targetId === file!.id,
    ),
  );
  await request(server)
    .get("/admin/audit")
    .set(auth(viewer.body.accessToken))
    .expect(403);
  assert.equal(
    file.checksum,
    createHash("sha256").update("hello world").digest("hex"),
  );
  assert.deepEqual(uploaded[0], Buffer.from("hello world"));
  const signed = await request(server)
    .post(`/stream/${file.id}/token`)
    .set(auth(admin.body.accessToken))
    .expect(201);
  assert.equal(signed.body.expiresIn, 600);
  const streamUrl = `/stream/${file.id}?token=${encodeURIComponent(signed.body.token)}`;
  const signedRange = await request(server)
    .get(streamUrl)
    .set("Range", "bytes=2-6")
    .expect(206);
  assert.equal(signedRange.headers["content-range"], "bytes 2-6/11");
  assert.equal(signedRange.headers["accept-ranges"], "bytes");
  assert.equal(signedRange.headers["content-length"], "5");
  assert.equal(signedRange.headers["content-type"], "video/mp4");
  assert.equal(signedRange.body.toString(), "llo w");
  const openRange = await request(server)
    .get(streamUrl)
    .set("Range", "bytes=6-")
    .expect(206);
  assert.equal(openRange.headers["content-range"], "bytes 6-10/11");
  assert.equal(openRange.body.toString(), "world");
  const invalidRange = await request(server)
    .get(streamUrl)
    .set("Range", "bytes=11-")
    .expect(416);
  assert.equal(invalidRange.headers["content-range"], "bytes */11");
  await request(server).get(`/stream/${file.id}`).expect(401);
  await request(server).get(`/files/${file.id}/thumbnail`).expect(200);
  const image = await app.get(DataSource).getRepository(FileEntity).save({
    name: "poster.jpg",
    size: "11",
    mime: "image/jpeg",
    folderId: null,
    channelId,
    telegramMessageId: 5252,
    status: FileStatus.Ready,
    source: FileSource.Import,
    telegramUniqueId: "poster-unique",
    originalChatId: "source",
    originalMessageId: 33,
  });
  const imageResponse = await request(server)
    .get(`/files/${image.id}/image`)
    .expect(200);
  assert.equal(imageResponse.body.toString(), "hello world");
  const rootFiles = await request(server)
    .get("/files?rootOnly=true")
    .set(auth(admin.body.accessToken))
    .expect(200);
  assert.deepEqual(
    rootFiles.body.items.map((item: { id: string }) => item.id),
    [image.id],
  );

  await request(server)
    .patch(`/files/${file.id}`)
    .set(auth(editor.body.accessToken))
    .send({ name: "Renamed.mp4", folderId: root.body.id })
    .expect(200);
  await request(server)
    .delete(`/folders/${child.body.id}`)
    .set(auth(admin.body.accessToken))
    .expect(204);
  const newChild = await request(server)
    .post("/folders")
    .set(auth(admin.body.accessToken))
    .send({ name: "Action again", parentId: root.body.id })
    .expect(201);
  const moved = await request(server)
    .post("/files/bulk/move")
    .set(auth(admin.body.accessToken))
    .send({ ids: [file.id], folderId: newChild.body.id })
    .expect(200);
  assert.equal(moved.body.moved, 1);
  await request(server)
    .post("/files/bulk/delete")
    .set(auth(admin.body.accessToken))
    .send({ ids: [file.id] })
    .expect(200);
  assert.deepEqual(deleted, []);
  await request(server)
    .get(`/files/${file.id}`)
    .set(auth(admin.body.accessToken))
    .expect(404);
  const trash = await request(server)
    .get("/admin/trash")
    .set(auth(admin.body.accessToken))
    .expect(200);
  assert.ok(
    trash.body.files.some((item: { id: string }) => item.id === file.id),
  );
  await request(server)
    .post(`/admin/trash/files/${file.id}/restore`)
    .set(auth(admin.body.accessToken))
    .expect(201);
  await request(server)
    .get(`/files/${file.id}`)
    .set(auth(admin.body.accessToken))
    .expect(200);
  await request(server)
    .delete(`/folders/${root.body.id}?force=true`)
    .set(auth(admin.body.accessToken))
    .expect(204);
  await request(server).get("/docs").expect(200);
});

test("gallery uploads three images, reorders, captions, soft deletes, restores, and reloads", async () => {
  const server = app.getHttpServer();
  const login = await request(server).post("/auth/login").send({ email: "files-admin@example.com", password: "password-123" }).expect(200);
  const auth = { Authorization: `Bearer ${login.body.accessToken}` };
  await request(server).post("/uploads").set(auth).send({ name: "oversize.png", size: 10 * 1024 * 1024 + 1, mime: "image/png" }).expect(400);
  await request(server).post("/uploads").set(auth).send({ name: "unsupported.svg", size: 100, mime: "image/svg+xml" }).expect(400);
  const video = await app.get(DataSource).getRepository(FileEntity).save({ name: "gallery.mp4", size: "100", mime: "video/mp4", folderId: null, channelId: null, telegramMessageId: null, status: FileStatus.Ready });
  const media = await request(server).post("/admin/catalog/media").set(auth).send({ type: "movie", slug: `gallery-${randomUUID()}`, fileId: video.id }).expect(201);
  const imageIds: string[] = [];
  for (let index = 0; index < 3; index++) {
    const bytes = await sharp({ create: { width: 80, height: 60, channels: 3, background: { r: 40 * index, g: 80, b: 120 } } }).jpeg().toBuffer();
    const session = await request(server).post("/uploads").set(auth).send({ name: `still-${index}.jpg`, size: bytes.length, mime: "image/jpeg" }).expect(201);
    await request(server).patch(`/uploads/${session.body.id}`).set(auth).set("Content-Type", "application/octet-stream").set("Content-Range", `bytes 0-${bytes.length - 1}/${bytes.length}`).send(bytes).expect(200);
    const completed = await request(server).post(`/uploads/${session.body.id}/complete`).set(auth).expect(202);
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      const file = await app.get(DataSource).getRepository(FileEntity).findOneBy({ id: completed.body.id });
      if (file?.status === FileStatus.Ready) { assert.ok(file.thumbnailFileId); assert.ok(file.metadata.blurhash); ready = true; break; }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ready);
    const image = await request(server).post(`/admin/catalog/media/${media.body.id}/images`).set(auth).send({ fileId: completed.body.id, kind: "screenshot" }).expect(201);
    imageIds.push(image.body.id);
  }
  await request(server).put(`/admin/catalog/images/${imageIds[0]}/captions/km`).set(auth).send({ caption: "រូបភាពទីមួយ" }).expect(200);
  const ordered = [imageIds[2], imageIds[0], imageIds[1]];
  await request(server).patch(`/admin/catalog/media/${media.body.id}/images/reorder`).set(auth).send({ ids: ordered }).expect(200);
  await request(server).patch(`/admin/catalog/media/${media.body.id}/images/reorder`).set(auth).send({ ids: ordered }).expect(200);
  const before = await request(server).get(`/admin/catalog/media/${media.body.id}/images`).set(auth).expect(200);
  assert.deepEqual(before.body.map((item: { id: string }) => item.id), ordered);
  assert.equal(before.body[1].translations.find((row: { locale: string }) => row.locale === "km").caption, "រូបភាពទីមួយ");
  assert.match(before.body[0].thumbnailUrl, /\/thumbnail$/);
  await request(server).delete(`/admin/catalog/images/${imageIds[0]}`).set(auth).expect(204);
  const afterDelete = await request(server).get(`/admin/catalog/media/${media.body.id}/images`).set(auth).expect(200);
  assert.deepEqual(afterDelete.body.map((item: { id: string }) => item.id), [imageIds[2], imageIds[1]]);
  await request(server).post(`/admin/catalog/images/${imageIds[0]}/restore`).set(auth).expect(201);
  const afterUndo = await request(server).get(`/admin/catalog/media/${media.body.id}/images`).set(auth).expect(200);
  assert.deepEqual(afterUndo.body.map((item: { id: string }) => item.id), ordered);
});
