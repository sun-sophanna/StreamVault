import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { FileStatus } from "@streamvault/shared";
import request from "supertest";
import { DataSource } from "typeorm";
import { configureApp } from "../src/configure-app";
import { FileEntity } from "../src/files/file.entity";
import { TelegramService } from "../src/telegram/telegram.service";

let app: INestApplication;
let adminDatabase: DataSource;
let databaseName: string;

before(async () => {
  const base = new URL(
    process.env.DATABASE_URL ??
      "postgres://streamvault:streamvault@localhost:5432/streamvault",
  );
  databaseName = `streamvault_search_${randomUUID().replaceAll("-", "")}`;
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
    "search-e2e-access-secret-at-least-32-characters";
  process.env.JWT_REFRESH_SECRET =
    "search-e2e-refresh-secret-at-least-32-characters";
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

test("Khmer substring and English fuzzy search, filters, facets, suggestions, history, and genre tree", async () => {
  const server = app.getHttpServer();
  const account = await request(server)
    .post("/auth/register")
    .send({ email: "search-admin@example.com", password: "password-123" })
    .expect(201);
  const auth = { Authorization: `Bearer ${account.body.accessToken}` };
  const file = await app.get(DataSource).getRepository(FileEntity).save({
    name: "search.mp4",
    size: "100",
    mime: "video/mp4",
    folderId: null,
    channelId: null,
    telegramMessageId: null,
    status: FileStatus.Ready,
  });
  const parent = await request(server)
    .post("/admin/catalog/genres")
    .set(auth)
    .send({ slug: "drama", sortOrder: 1 })
    .expect(201);
  const child = await request(server)
    .post("/admin/catalog/genres")
    .set(auth)
    .send({ slug: "romance", parentId: parent.body.id, sortOrder: 2 })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/genres/${parent.body.id}/translations/en`)
    .set(auth)
    .send({ name: "Drama" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/genres/${child.body.id}/translations/km`)
    .set(auth)
    .send({ name: "ស្នេហា" })
    .expect(200);
  const tag = await request(server)
    .post("/admin/catalog/tags")
    .set(auth)
    .send({ slug: "festival" })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/tags/${tag.body.id}/translations/en`)
    .set(auth)
    .send({ name: "Festival" })
    .expect(200);
  const person = await request(server)
    .post("/admin/catalog/people")
    .set(auth)
    .send({})
    .expect(201);
  await request(server)
    .put(`/admin/catalog/people/${person.body.id}/translations/en`)
    .set(auth)
    .send({ name: "Sokha Director" })
    .expect(200);
  const film = await request(server)
    .post("/admin/catalog/media")
    .set(auth)
    .send({
      type: "movie",
      slug: "hidden-city",
      fileId: file.id,
      year: 2024,
      rating: 8.4,
      originalTitle: "Café Hidden City",
      country: "KH",
      originalLanguage: "km",
      audioLanguages: ["km", "en"],
      subtitleLanguages: ["en"],
      qualityBadges: ["HD", "FHD"],
      ageRating: "PG-13",
    })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/media/${film.body.id}/translations/en`)
    .set(auth)
    .send({ title: "Hidden City", description: "English description" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${film.body.id}/translations/km`)
    .set(auth)
    .send({ title: "រឿងស្នេហ៍នៅភ្នំពេញ", description: "សេចក្ដីពិពណ៌នា" })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${film.body.id}/genres`)
    .set(auth)
    .send({ genreIds: [child.body.id] })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${film.body.id}/tags`)
    .set(auth)
    .send({ ids: [tag.body.id] })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${film.body.id}/credits`)
    .set(auth)
    .send({ credits: [{ personId: person.body.id, role: "director" }] })
    .expect(200);
  await request(server)
    .put(`/admin/catalog/media/${film.body.id}/publish`)
    .set(auth)
    .send({ isPublished: true })
    .expect(200);
  const draft = await request(server)
    .post("/admin/catalog/media")
    .set(auth)
    .send({ type: "movie", slug: "hidden-draft", fileId: file.id })
    .expect(201);
  await request(server)
    .put(`/admin/catalog/media/${draft.body.id}/translations/en`)
    .set(auth)
    .send({ title: "Hidden Draft", description: "Draft" })
    .expect(200);

  const khmer = await request(server)
    .get("/catalog/search")
    .query({ q: "ស្នេហ៍នៅ", lang: "km" })
    .set(auth)
    .expect(200);
  assert.equal(khmer.body.total, 1);
  assert.equal(khmer.body.items[0].title, "រឿងស្នេហ៍នៅភ្នំពេញ");
  const english = await request(server)
    .get("/catalog/search")
    .query({ q: "Cafe Hiden City", lang: "en" })
    .expect(200);
  assert.equal(english.body.items[0].id, film.body.id);
  for (const q of ["Sokha Director", "Festival"]) {
    const related = await request(server)
      .get("/catalog/search")
      .query({ q })
      .expect(200);
    assert.equal(related.body.items[0].id, film.body.id);
  }
  const filtered = await request(server)
    .get("/catalog/search")
    .query({
      genreIds: parent.body.id,
      tagIds: tag.body.id,
      yearFrom: 2024,
      yearTo: 2024,
      ratingMin: 8,
      country: "KH",
      language: "km",
      audioLanguage: "en",
      subtitleLanguage: "en",
      quality: "FHD",
      ageRating: "PG-13",
      type: "movie",
    })
    .expect(200);
  assert.equal(filtered.body.total, 1);
  assert.equal(
    filtered.body.facets.genres.find(
      (row: { id: string }) => row.id === parent.body.id,
    ).count,
    1,
  );
  assert.deepEqual(filtered.body.facets.years, [{ year: 2024, count: 1 }]);
  assert.deepEqual(filtered.body.facets.countries, [
    { country: "KH", count: 1 },
  ]);
  assert.ok(
    filtered.body.facets.qualities.some(
      (row: { quality: string }) => row.quality === "FHD",
    ),
  );
  const childFilter = await request(server)
    .get("/catalog/search")
    .query({ subgenreIds: child.body.id })
    .expect(200);
  assert.equal(childFilter.body.total, 1);
  await request(server)
    .get("/catalog/search")
    .query({ yearFrom: 2025, yearTo: 2024 })
    .expect(400);
  await request(server)
    .get("/catalog/search")
    .query({ genreIds: "invalid" })
    .expect(400);
  const titleSuggestion = await request(server)
    .get("/catalog/suggest")
    .query({ q: "Hidden" })
    .expect(200);
  assert.ok(
    titleSuggestion.body.some(
      (row: { kind: string; id: string }) =>
        row.kind === "title" && row.id === film.body.id,
    ),
  );
  const personSuggestion = await request(server)
    .get("/catalog/suggest")
    .query({ q: "Sokha" })
    .expect(200);
  assert.ok(
    personSuggestion.body.some(
      (row: { kind: string; id: string }) =>
        row.kind === "person" && row.id === person.body.id,
    ),
  );
  await request(server).get("/catalog/search/history").expect(401);
  const history = await request(server)
    .get("/catalog/search/history")
    .set(auth)
    .expect(200);
  assert.equal(history.body[0].query, "ស្នេហ៍នៅ");
  const trending = await request(server)
    .get("/catalog/search/trending")
    .expect(200);
  assert.ok(
    trending.body.some((row: { query: string }) => row.query === "ស្នេហ៍នៅ"),
  );
  assert.ok(
    trending.body.some((row: { query: string }) => row.query === "Festival"),
  );
  await request(server).delete("/catalog/search/history").set(auth).expect(204);
  const cleared = await request(server)
    .get("/catalog/search/history")
    .set(auth)
    .expect(200);
  assert.deepEqual(cleared.body, []);
  const tree = await request(server)
    .get("/catalog/genres/tree?lang=km")
    .expect(200);
  const drama = tree.body.find(
    (row: { id: string }) => row.id === parent.body.id,
  );
  assert.equal(drama.name, "Drama");
  assert.equal(drama.count, 1);
  assert.equal(drama.subgenres[0].name, "ស្នេហា");
  assert.equal(drama.subgenres[0].count, 1);
});
