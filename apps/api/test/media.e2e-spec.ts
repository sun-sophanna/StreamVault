import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { FileStatus } from "@streamvault/shared";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import request from "supertest";
import { DataSource } from "typeorm";
import { configureApp } from "../src/configure-app";
import { FileEntity } from "../src/files/file.entity";
import { Media, WatchProgress } from "../src/media/media.entities";
import { MediaService } from "../src/media/media.service";
import { TelegramService } from "../src/telegram/telegram.service";

let app: INestApplication;
let adminDatabase: DataSource;
let databaseName: string;

before(async () => {
  const base = new URL(
    process.env.DATABASE_URL ??
      "postgres://streamvault:streamvault@localhost:5432/streamvault",
  );
  databaseName = `streamvault_media_${randomUUID().replaceAll("-", "")}`;
  const adminUrl = new URL(base);
  adminUrl.pathname = "/postgres";
  adminDatabase = new DataSource({
    type: "postgres",
    url: adminUrl.toString(),
  });
  await adminDatabase.initialize();
  await adminDatabase.query(`CREATE DATABASE "${databaseName}"`);
  base.pathname = `/${databaseName}`;
  process.env.DATABASE_URL = base.toString();
  process.env.REDIS_URL ??= "redis://localhost:6379";
  process.env.JWT_ACCESS_SECRET =
    "media-e2e-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET =
    "media-e2e-refresh-secret-at-least-32-characters";
  process.env.JWT_ACCESS_TTL = "900";
  process.env.JWT_REFRESH_TTL = "604800";
  process.env.NODE_ENV = "test";
  const { AppModule } = await import("../src/app.module");
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(TelegramService)
    .useValue({})
    .compile();
  app = module.createNestApplication();
  configureApp(app);
  await app.get(DataSource).runMigrations();
  await app.init();
});

after(async () => {
  if (app) await app.close();
  if (adminDatabase?.isInitialized) {
    await adminDatabase.query(
      `DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`,
    );
    await adminDatabase.destroy();
  }
});

test("Khmer fallback, catalog publishing, favorites, and watch progress", async () => {
  const server = app.getHttpServer();
  const admin = await request(server)
    .post("/auth/register")
    .send({ email: "catalog-admin@example.com", password: "password-123" })
    .expect(201);
  const viewer = await request(server)
    .post("/auth/register")
    .send({ email: "catalog-viewer@example.com", password: "password-123" })
    .expect(201);
  const adminAuth = { Authorization: `Bearer ${admin.body.accessToken}` };
  const viewerAuth = { Authorization: `Bearer ${viewer.body.accessToken}` };
  const file = await app.get(DataSource).getRepository(FileEntity).save({
    name: "film.mp4",
    size: "100",
    mime: "video/mp4",
    durationSec: 90,
    folderId: null,
    channelId: null,
    telegramMessageId: null,
    status: FileStatus.Ready,
  });
  const media = await request(server)
    .post("/admin/catalog/media")
    .set(adminAuth)
    .send({
      type: "movie",
      slug: "khmer-film",
      year: 2024,
      rating: 8.5,
      fileId: file.id,
    })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/publish`)
    .set(adminAuth)
    .send({ isPublished: true })
    .expect(400);
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/translations/en`)
    .set(adminAuth)
    .send({ title: "English Title", description: "English description" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/publish`)
    .set(adminAuth)
    .send({ isPublished: true })
    .expect(200);
  await request(server)
    .patch(`/admin/catalog/media/${media.body.id}`)
    .set(adminAuth)
    .send({ fileId: null })
    .expect(400);
  const fallback = await request(server)
    .get("/catalog/media/khmer-film?lang=km")
    .expect(200);
  assert.equal(fallback.body.title, "English Title");
  assert.equal(fallback.body.locale, "en");
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/translations/km`)
    .set(adminAuth)
    .send({ title: "ខ្សែភាពយន្តខ្មែរ", description: "សេចក្ដីពិពណ៌នា" })
    .expect(200);
  const khmer = await request(server)
    .get("/catalog/media/khmer-film")
    .set("Accept-Language", "km-KH, en;q=0.8")
    .expect(200);
  assert.equal(khmer.body.title, "ខ្សែភាពយន្តខ្មែរ");
  const search = await request(server)
    .get("/catalog/media?q=English&lang=km")
    .expect(200);
  assert.equal(search.body.total, 1);
  assert.equal(search.body.items[0].title, "ខ្សែភាពយន្តខ្មែរ");
  const collection = await request(server)
    .get(`/catalog/collection?ids=${media.body.id}&lang=km`)
    .expect(200);
  assert.equal(collection.body.length, 1);
  assert.equal(collection.body[0].title, "ខ្សែភាពយន្តខ្មែរ");
  await request(server).get("/catalog/collection?ids=invalid").expect(400);
  await request(server)
    .post(`/admin/catalog/genres`)
    .set(viewerAuth)
    .send({ slug: "action" })
    .expect(403);
  await request(server)
    .post(`/favorites/${media.body.id}/toggle`)
    .set(viewerAuth)
    .expect(201);
  const favorites = await request(server)
    .get("/favorites?lang=km")
    .set(viewerAuth)
    .expect(200);
  assert.equal(favorites.body[0].title, "ខ្សែភាពយន្តខ្មែរ");
  await request(server)
    .put("/watch/progress")
    .set(viewerAuth)
    .send({ mediaId: media.body.id, positionSec: 20 })
    .expect(200);
  await request(server)
    .put("/watch/progress")
    .set(viewerAuth)
    .send({ mediaId: media.body.id, positionSec: 45 })
    .expect(200);
  const progress = await app
    .get(DataSource)
    .getRepository(WatchProgress)
    .findBy({ userId: viewer.body.user.id });
  assert.equal(progress.length, 1);
  assert.ok(progress[0]);
  assert.equal(progress[0].positionSec, 45);
  const continued = await request(server)
    .get("/watch/continue?lang=km")
    .set(viewerAuth)
    .expect(200);
  assert.equal(continued.body[0].positionSec, 45);
  assert.equal(continued.body[0].durationSec, 90);
  const home = await request(server)
    .get("/catalog/home?lang=km")
    .set(viewerAuth)
    .expect(200);
  assert.equal(home.body.continueWatching[0].slug, "khmer-film");
});

test("series episodes and genre translations resolve with English fallback", async () => {
  const server = app.getHttpServer();
  const admin = await request(server)
    .post("/auth/login")
    .send({ email: "catalog-admin@example.com", password: "password-123" })
    .expect(200);
  const viewer = await request(server)
    .post("/auth/login")
    .send({ email: "catalog-viewer@example.com", password: "password-123" })
    .expect(200);
  const adminAuth = { Authorization: `Bearer ${admin.body.accessToken}` };
  const viewerAuth = { Authorization: `Bearer ${viewer.body.accessToken}` };
  const file = await app.get(DataSource).getRepository(FileEntity).save({
    name: "episode.mp4",
    size: "100",
    mime: "video/mp4",
    folderId: null,
    channelId: null,
    telegramMessageId: null,
    status: FileStatus.Ready,
  });
  const series = await request(server)
    .post("/admin/catalog/media")
    .set(adminAuth)
    .send({ type: "series", slug: "test-series" })
    .expect(201);
  const genre = await request(server)
    .post("/admin/catalog/genres")
    .set(adminAuth)
    .send({ slug: "drama" })
    .expect(201);
  await request(server)
    .post("/admin/catalog/genres")
    .set(adminAuth)
    .send({ slug: "drama" })
    .expect(409);
  await request(server)
    .put(`/admin/catalog/genres/${genre.body.id}/translations/en`)
    .set(adminAuth)
    .send({ name: "Drama" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${series.body.id}/genres`)
    .set(adminAuth)
    .send({ genreIds: [genre.body.id] })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${series.body.id}/translations/en`)
    .set(adminAuth)
    .send({ title: "Test Series", description: "English summary" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${series.body.id}/publish`)
    .set(adminAuth)
    .send({ isPublished: true })
    .expect(400);
  const season = await request(server)
    .post(`/admin/catalog/media/${series.body.id}/seasons`)
    .set(adminAuth)
    .send({ number: 1 })
    .expect(201);
  const episode = await request(server)
    .post(`/admin/catalog/seasons/${season.body.id}/episodes`)
    .set(adminAuth)
    .send({ number: 1, fileId: file.id, durationSec: 120 })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/media/${series.body.id}/publish`)
    .set(adminAuth)
    .send({ isPublished: true })
    .expect(400);
  await request(server)
    .put(`/admin/catalog/episodes/${episode.body.id}/translations/en`)
    .set(adminAuth)
    .send({ title: "Pilot", description: "The first episode" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${series.body.id}/publish`)
    .set(adminAuth)
    .send({ isPublished: true })
    .expect(200);
  await request(server)
    .delete(`/admin/catalog/episodes/${episode.body.id}/translations/en`)
    .set(adminAuth)
    .expect(409);
  const catalog = await request(server)
    .get("/catalog/media?genre=drama&type=series&lang=km")
    .expect(200);
  assert.equal(catalog.body.total, 1);
  assert.equal(catalog.body.items[0].title, "Test Series");
  const detail = await request(server)
    .get("/catalog/media/test-series?lang=km")
    .expect(200);
  assert.equal(detail.body.genres[0].name, "Drama");
  const episodes = await request(server)
    .get("/catalog/media/test-series/episodes?lang=km")
    .expect(200);
  assert.equal(episodes.body[0].episodes[0].title, "Pilot");
  await request(server)
    .put("/watch/progress")
    .set(viewerAuth)
    .send({
      mediaId: series.body.id,
      episodeId: episode.body.id,
      positionSec: 30,
    })
    .expect(200);
  await request(server)
    .put("/watch/progress")
    .set(viewerAuth)
    .send({ mediaId: series.body.id, positionSec: 10 })
    .expect(400);
  const continued = await request(server)
    .get("/watch/continue?lang=en")
    .set(viewerAuth)
    .expect(200);
  assert.ok(
    continued.body.some(
      (item: { slug: string; episodeId: string }) =>
        item.slug === "test-series" && item.episodeId === episode.body.id,
    ),
  );
});

test("genre hierarchy, ordered gallery, curated collections, and scheduled publishing", async () => {
  const server = app.getHttpServer();
  const login = await request(server)
    .post("/auth/login")
    .send({ email: "catalog-admin@example.com", password: "password-123" })
    .expect(200);
  const auth = { Authorization: `Bearer ${login.body.accessToken}` };
  const db = app.get(DataSource);
  const video = await db.getRepository(FileEntity).save({
    name: "feature.mp4",
    size: "100",
    mime: "video/mp4",
    folderId: null,
    channelId: null,
    telegramMessageId: null,
    status: FileStatus.Ready,
  });
  const imageFile = await db.getRepository(FileEntity).save({
    name: "still.jpg",
    size: "100",
    mime: "image/jpeg",
    folderId: null,
    channelId: null,
    telegramMessageId: null,
    status: FileStatus.Ready,
  });
  const parent = await request(server)
    .post("/admin/catalog/genres")
    .set(auth)
    .send({ slug: "cinema", sortOrder: 1, icon: "film" })
    .expect(201);
  const child = await request(server)
    .post("/admin/catalog/genres")
    .set(auth)
    .send({ slug: "cinema-drama", parentId: parent.body.id, sortOrder: 2 })
    .expect(201);
  await request(server)
    .post("/admin/catalog/genres")
    .set(auth)
    .send({ slug: "too-deep", parentId: child.body.id })
    .expect(400);
  await assert.rejects(
    db.query(`INSERT INTO genres (slug, parent_id) VALUES ($1, $2)`, [
      "forbidden-depth",
      child.body.id,
    ]),
  );
  const media = await request(server)
    .post("/admin/catalog/media")
    .set(auth)
    .send({
      type: "movie",
      slug: "tree-film",
      fileId: video.id,
      originalTitle: "Original Film",
      qualityBadges: ["HD", "FHD"],
      ageRating: "PG-13",
    })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/translations/en`)
    .set(auth)
    .send({ title: "Tree Film", description: "English description" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/genres`)
    .set(auth)
    .send({ genreIds: [child.body.id] })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/publish`)
    .set(auth)
    .send({ isPublished: true })
    .expect(200);
  await assert.rejects(
    db.query(`UPDATE media SET is_published = false WHERE id = $1`, [
      media.body.id,
    ]),
  );
  const filtered = await request(server)
    .get("/catalog/media?genre=cinema&lang=km")
    .expect(200);
  assert.ok(
    filtered.body.items.some(
      (item: { id: string }) => item.id === media.body.id,
    ),
  );
  const first = await request(server)
    .post(`/admin/catalog/media/${media.body.id}/images`)
    .set(auth)
    .send({ fileId: imageFile.id, kind: "screenshot" })
    .expect(201);
  const second = await request(server)
    .post(`/admin/catalog/media/${media.body.id}/images`)
    .set(auth)
    .send({ fileId: imageFile.id, kind: "backdrop" })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/images/${first.body.id}/captions/en`)
    .set(auth)
    .send({ caption: "English still" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/images/order`)
    .set(auth)
    .send({ ids: [second.body.id, first.body.id] })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/images/order`)
    .set(auth)
    .send({ ids: [first.body.id] })
    .expect(400);
  const detail = await request(server)
    .get("/catalog/media/tree-film?lang=km")
    .expect(200);
  assert.deepEqual(
    detail.body.gallery.map((row: { id: string }) => row.id),
    [second.body.id, first.body.id],
  );
  assert.equal(detail.body.gallery[1].caption, "English still");
  assert.equal(detail.body.originalTitle, "Original Film");
  const tag = await request(server)
    .post("/admin/catalog/tags")
    .set(auth)
    .send({ slug: "award-winner" })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/tags/${tag.body.id}/translations/en`)
    .set(auth)
    .send({ name: "Award Winner" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/tags`)
    .set(auth)
    .send({ ids: [tag.body.id] })
    .expect(200);
  const person = await request(server)
    .post("/admin/catalog/people")
    .set(auth)
    .send({ photoFileId: imageFile.id })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/people/${person.body.id}/translations/en`)
    .set(auth)
    .send({ name: "Example Director" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${media.body.id}/credits`)
    .set(auth)
    .send({
      credits: [{ personId: person.body.id, role: "director", sortOrder: 0 }],
    })
    .expect(200);
  const enriched = await request(server)
    .get("/catalog/media/tree-film?lang=km")
    .expect(200);
  assert.equal(enriched.body.tags[0].name, "Award Winner");
  assert.equal(enriched.body.people[0].person.name, "Example Director");
  const collection = await request(server)
    .post("/admin/catalog/collections")
    .set(auth)
    .send({ slug: "editors-picks", isPublic: true })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/collections/${collection.body.id}/translations/en`)
    .set(auth)
    .send({ title: "Editor's Picks", description: "Curated" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/collections/${collection.body.id}/media`)
    .set(auth)
    .send({ ids: [media.body.id] })
    .expect(200);
  const publicCollection = await request(server)
    .get("/catalog/collections/editors-picks?lang=km")
    .expect(200);
  assert.equal(publicCollection.body.title, "Editor's Picks");
  assert.equal(publicCollection.body.media[0].id, media.body.id);
  const scheduled = await request(server)
    .post("/admin/catalog/media")
    .set(auth)
    .send({ type: "movie", slug: "scheduled-film", fileId: video.id })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/media/${scheduled.body.id}/translations/en`)
    .set(auth)
    .send({ title: "Scheduled Film", description: "Later" })
    .expect(200);
  await request(server)
    .patch(`/admin/catalog/media/${scheduled.body.id}`)
    .set(auth)
    .send({
      status: "scheduled",
      publishAt: new Date(Date.now() + 60_000).toISOString(),
    })
    .expect(200);
  await db
    .getRepository(Media)
    .update(scheduled.body.id, { publishAt: new Date(Date.now() - 60_000) });
  const redis = new IORedis(process.env.REDIS_URL!, {
    maxRetriesPerRequest: null,
  });
  const queueName = `publish-media-${createHash("sha256").update(process.env.DATABASE_URL!).digest("hex").slice(0, 16)}`;
  const queue = new Queue(queueName, { connection: redis });
  try {
    assert.ok((await queue.getJobSchedulers()).length > 0);
  } finally {
    await queue.close();
    await redis.quit();
  }
  const result = await app.get(MediaService).publishDue();
  assert.equal(result.published, 1);
  const published = await request(server)
    .get("/catalog/media/scheduled-film")
    .expect(200);
  assert.equal(published.body.status, "published");
  await request(server)
    .delete(`/admin/catalog/media/${scheduled.body.id}`)
    .set(auth)
    .expect(204);
  await request(server).get("/catalog/media/scheduled-film").expect(404);
  const trash = await request(server).get("/admin/trash").set(auth).expect(200);
  assert.ok(
    trash.body.media.some(
      (item: { id: string }) => item.id === scheduled.body.id,
    ),
  );
  await request(server)
    .post(`/admin/trash/media/${scheduled.body.id}/restore`)
    .set(auth)
    .expect(201);
  await request(server).get("/catalog/media/scheduled-film").expect(200);
});
