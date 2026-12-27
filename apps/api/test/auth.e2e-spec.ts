import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { UserLocale, UserRole } from "@streamvault/shared";
import request from "supertest";
import { DataSource } from "typeorm";
import { configureApp } from "../src/configure-app";
import { TelegramLinkService } from "../src/telegram/telegram-link.service";
import { EmailService } from "../src/auth/email.service";

let app: INestApplication;
let adminDatabase: DataSource;
let databaseName: string;
const sentLinks: Array<{ to: string; path: string; token: string }> = [];

before(async () => {
  const baseUrl = new URL(
    process.env.DATABASE_URL ??
      "postgres://streamvault:streamvault@localhost:5432/streamvault",
  );
  databaseName = `streamvault_e2e_${randomUUID().replaceAll("-", "")}`;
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
  process.env.JWT_ACCESS_SECRET = "e2e-access-secret-only-for-local-testing-32";
  process.env.JWT_REFRESH_SECRET =
    "e2e-refresh-secret-only-for-local-testing-32";
  process.env.JWT_ACCESS_TTL = "900";
  process.env.JWT_REFRESH_TTL = "604800";
  process.env.NODE_ENV = "test";
  const { AppModule } = await import("../src/app.module");
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).overrideProvider(EmailService).useValue({
    configured: true,
    sendLink: async (to: string, _subject: string, path: string, token: string) => {
      sentLinks.push({ to, path, token });
    },
  }).compile();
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

test("register, login, refresh, logout, and admin role protection", async () => {
  const server = app.getHttpServer();
  const adminRegistration = await request(server)
    .post("/auth/register")
    .send({ email: "ADMIN@EXAMPLE.COM", password: "password-123" })
    .expect(201);
  assert.equal(adminRegistration.body.user.email, "admin@example.com");
  assert.equal(adminRegistration.body.user.role, UserRole.Admin);
  assert.equal(adminRegistration.body.user.locale, UserLocale.Khmer);
  assert.equal(adminRegistration.body.user.passwordHash, undefined);
  assert.equal(typeof adminRegistration.body.accessToken, "string");
  const stored = (await app
    .get(DataSource)
    .query(
      "SELECT password_hash, refresh_token_hash FROM users WHERE email = $1",
      ["admin@example.com"],
    )) as Array<{ password_hash: string; refresh_token_hash: string }>;
  const row = stored[0];
  assert.ok(row);
  assert.match(row.password_hash, /^\$argon2/);
  assert.match(row.refresh_token_hash, /^\$argon2/);
  assert.notEqual(row.password_hash, "password-123");
  assert.notEqual(row.refresh_token_hash, adminRegistration.body.refreshToken);

  const duplicate = await request(server)
    .post("/auth/register")
    .send({ email: "admin@example.com", password: "password-123" })
    .expect(409);
  assert.equal(duplicate.body.error.code, "CONFLICT");
  const invalid = await request(server)
    .post("/auth/register")
    .send({ email: "not-an-email", password: "short" })
    .expect(400);
  assert.equal(invalid.body.error.code, "VALIDATION_ERROR");
  assert.ok(Array.isArray(invalid.body.error.details));
  await request(server).get("/docs").expect(200);

  const viewerRegistration = await request(server)
    .post("/auth/register")
    .send({
      email: "viewer@example.com",
      password: "password-456",
      locale: UserLocale.English,
    })
    .expect(201);
  assert.equal(viewerRegistration.body.user.role, UserRole.Viewer);
  assert.equal(viewerRegistration.body.user.locale, UserLocale.English);

  const forbidden = await request(server)
    .get("/auth/users")
    .set("Authorization", `Bearer ${viewerRegistration.body.accessToken}`)
    .expect(403);
  assert.equal(forbidden.body.error.code, "FORBIDDEN");

  const users = await request(server)
    .get("/auth/users")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .expect(200);
  assert.equal(users.body.length, 2);
  assert.equal(users.body[0].passwordHash, undefined);

  await request(server).get("/admin/jobs")
    .set("Authorization", `Bearer ${viewerRegistration.body.accessToken}`).expect(403);
  const jobs = await request(server).get("/admin/jobs")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`).expect(200);
  assert.ok(Array.isArray(jobs.body.items));
  const boardTicket = await request(server).post("/admin/jobs/board-ticket")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`).expect(201);
  assert.match(boardTicket.body.url, /^\/admin\/queues\?ticket=/);

  const unlinkedStatus = await request(server)
    .get("/telegram/link-status")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .expect(200);
  assert.equal(unlinkedStatus.body.linked, false);

  await request(server)
    .post("/telegram/link-code")
    .set("Authorization", `Bearer ${viewerRegistration.body.accessToken}`)
    .expect(201);
  const linkCode = await request(server)
    .post("/telegram/link-code")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .expect(201);
  assert.match(linkCode.body.code, /^[A-F0-9]{12}$/);
  assert.ok(new Date(linkCode.body.expiresAt).getTime() > Date.now());
  const linked = await app
    .get(TelegramLinkService)
    .consumeCode(linkCode.body.code, "123456789");
  assert.equal(linked.userId, adminRegistration.body.user.id);
  const linkedStatus = await request(server)
    .get("/telegram/link-status")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .expect(200);
  assert.equal(linkedStatus.body.linked, true);
  await assert.rejects(() =>
    app.get(TelegramLinkService).consumeCode(linkCode.body.code, "123456789"),
  );

  const channel = {
    telegramChannelId: "1234567890123",
    accessHash: "-1234567890123",
    title: "Integration storage",
  };
  await request(server)
    .post("/telegram/channels")
    .set("Authorization", `Bearer ${viewerRegistration.body.accessToken}`)
    .send(channel)
    .expect(403);
  const registered = await request(server)
    .post("/telegram/channels")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send(channel)
    .expect(201);
  assert.equal(registered.body.telegramChannelId, channel.telegramChannelId);
  assert.equal(registered.body.usedBytes, "0");

  await request(server)
    .post("/auth/login")
    .send({ email: "admin@example.com", password: "wrong-password" })
    .expect(401);
  const login = await request(server)
    .post("/auth/login")
    .send({ email: "admin@example.com", password: "password-123" })
    .expect(200);
  const me = await request(server)
    .get("/auth/me")
    .set("Authorization", `Bearer ${login.body.accessToken}`)
    .expect(200);
  assert.equal(me.body.role, UserRole.Admin);
  assert.equal(me.body.passwordHash, undefined);

  const refresh = await request(server)
    .post("/auth/refresh")
    .send({ refreshToken: login.body.refreshToken })
    .expect(200);
  assert.notEqual(refresh.body.refreshToken, login.body.refreshToken);
  await request(server)
    .post("/auth/refresh")
    .send({ refreshToken: login.body.refreshToken })
    .expect(401);

  await request(server)
    .post("/auth/logout")
    .set("Authorization", `Bearer ${refresh.body.accessToken}`)
    .expect(200);
  await request(server)
    .post("/auth/refresh")
    .send({ refreshToken: refresh.body.refreshToken })
    .expect(401);

  const publicConfig = await request(server).get("/site/config").expect(200);
  assert.equal(publicConfig.body.version, 1);
  assert.equal(publicConfig.body.groups.theme.defaultTheme, "dark");
  await request(server)
    .get("/admin/settings/theme")
    .set("Authorization", `Bearer ${viewerRegistration.body.accessToken}`)
    .expect(403);
  const theme = await request(server)
    .get("/admin/settings/theme")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .expect(200);
  await request(server)
    .put("/admin/settings/theme")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send({
      version: theme.body.version,
      value: { ...theme.body.value, accentColor: "not-a-color" },
    })
    .expect(400);
  const updatedTheme = await request(server)
    .put("/admin/settings/theme")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send({
      version: theme.body.version,
      value: {
        ...theme.body.value,
        accentColor: "#123456",
        defaultTheme: "light",
      },
    })
    .expect(200);
  assert.equal(updatedTheme.body.version, 2);
  assert.equal(
    (await request(server).get("/site/config").expect(200)).body.groups.theme
      .accentColor,
    "#123456",
  );
  await request(server)
    .put("/admin/settings/theme")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send({ version: 1, value: updatedTheme.body.value })
    .expect(409);
  const audit = await request(server)
    .get("/admin/audit")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .expect(200);
  assert.ok(
    audit.body.some(
      (entry: { action: string; details: { group?: string } }) =>
        entry.action === "settings.update" && entry.details.group === "theme",
    ),
  );

  const access = publicConfig.body.groups.access;
  await request(server)
    .put("/admin/settings/access")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send({ version: 2, value: { ...access, registrationOpen: false } })
    .expect(200);
  await request(server)
    .post("/auth/register")
    .send({ email: "closed@example.com", password: "password-789" })
    .expect(403);

  const dashboard = await request(server)
    .get("/admin/dashboard")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .expect(200);
  assert.equal(typeof dashboard.body.totals.titles, "number");
  assert.equal(dashboard.body.plays.length, 30);
  await request(server)
    .get("/admin/users")
    .set("Authorization", `Bearer ${viewerRegistration.body.accessToken}`)
    .expect(403);
  const usersForAdmin = await request(server)
    .get("/admin/users")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .expect(200);
  assert.equal(usersForAdmin.body.total, 2);
  assert.equal(usersForAdmin.body.items[0].passwordHash, undefined);
  const roles = await request(server)
    .get("/admin/roles")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .expect(200);
  assert.equal(roles.body.length, 3);
  const customRole = await request(server)
    .post("/admin/roles")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send({ name: "user-manager", description: "Manages users", permissions: ["files.read", "users.manage"] })
    .expect(201);
  await request(server)
    .patch(`/admin/users/${viewerRegistration.body.user.id}`)
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send({ roleId: customRole.body.id })
    .expect(200);
  const customMe = await request(server)
    .get("/auth/me")
    .set("Authorization", `Bearer ${viewerRegistration.body.accessToken}`)
    .expect(200);
  assert.deepEqual(customMe.body.permissions, ["files.read", "users.manage"]);
  await request(server)
    .get("/admin/users")
    .set("Authorization", `Bearer ${viewerRegistration.body.accessToken}`)
    .expect(200);
  await request(server)
    .get("/auth/users")
    .set("Authorization", `Bearer ${viewerRegistration.body.accessToken}`)
    .expect(403);
  await request(server)
    .post(`/admin/users/${viewerRegistration.body.user.id}/force-logout`)
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .expect(201);
  await request(server)
    .get("/auth/me")
    .set("Authorization", `Bearer ${viewerRegistration.body.accessToken}`)
    .expect(401);
  const freshViewerLogin = await request(server)
    .post("/auth/login")
    .send({ email: "viewer@example.com", password: "password-456" })
    .expect(200);
  await request(server)
    .patch(`/admin/users/${adminRegistration.body.user.id}`)
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send({ disabled: true })
    .expect(400);
  await request(server)
    .patch(`/admin/users/${viewerRegistration.body.user.id}`)
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send({ disabled: true })
    .expect(200);
  await request(server)
    .get("/auth/me")
    .set("Authorization", `Bearer ${freshViewerLogin.body.accessToken}`)
    .expect(401);
  await request(server)
    .post("/auth/login")
    .send({ email: "viewer@example.com", password: "password-456" })
    .expect(401);

  const invite = await request(server)
    .post("/admin/users/invite")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send({ email: "invited@example.com", displayName: "Invited user" })
    .expect(201);
  assert.equal(invite.body.passwordHash, undefined);
  assert.equal(invite.body.token, undefined);
  const invitation = sentLinks.at(-1);
  assert.equal(invitation?.to, "invited@example.com");
  assert.equal(invitation?.path, "/accept-invite");
  await request(server).post("/auth/accept-invite")
    .send({ token: invitation!.token, password: "invited-password-123" }).expect(201);
  await request(server).post("/auth/accept-invite")
    .send({ token: invitation!.token, password: "invited-password-123" }).expect(401);
  const invitedLogin = await request(server).post("/auth/login")
    .send({ email: "invited@example.com", password: "invited-password-123" }).expect(200);
  assert.equal(invitedLogin.body.user.mustChangePassword, false);
  const invitedSessions = await request(server).get("/me/sessions")
    .set("Authorization", `Bearer ${invitedLogin.body.accessToken}`).expect(200);
  assert.equal(invitedSessions.body.length, 1);
  await request(server).delete(`/me/sessions/${invitedSessions.body[0].id}`)
    .set("Authorization", `Bearer ${invitedLogin.body.accessToken}`).expect(200);
  await request(server).get("/auth/me")
    .set("Authorization", `Bearer ${invitedLogin.body.accessToken}`).expect(401);
  await request(server).post(`/admin/users/${invite.body.id}/reset-password`)
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`).expect(201);
  const reset = sentLinks.at(-1);
  assert.equal(reset?.path, "/reset-password");
  await request(server).post("/auth/reset-password/confirm")
    .send({ token: reset!.token, password: "new-password-123" }).expect(201);
  await request(server).post("/auth/login")
    .send({ email: "invited@example.com", password: "invited-password-123" }).expect(401);
  await request(server).post("/auth/login")
    .send({ email: "invited@example.com", password: "new-password-123" }).expect(200);

  await request(server).post("/admin/users")
    .set("Authorization", `Bearer ${adminRegistration.body.accessToken}`)
    .send({ email: "created@example.com", password: "temporary-123" }).expect(201);
  const createdLogin = await request(server).post("/auth/login")
    .send({ email: "created@example.com", password: "temporary-123" }).expect(200);
  assert.equal(createdLogin.body.user.mustChangePassword, true);
  await request(server).get("/me/sessions")
    .set("Authorization", `Bearer ${createdLogin.body.accessToken}`).expect(403);
  await request(server).post("/me/change-password")
    .set("Authorization", `Bearer ${createdLogin.body.accessToken}`)
    .send({ currentPassword: "temporary-123", newPassword: "changed-123" }).expect(201);
  await request(server).get("/me/sessions")
    .set("Authorization", `Bearer ${createdLogin.body.accessToken}`).expect(200);

  const adminToken = `Bearer ${adminRegistration.body.accessToken}`;
  const updatedMe = await request(server).patch("/me")
    .set("Authorization", adminToken)
    .send({ displayName: "Administrator", locale: "en", theme: "dark" }).expect(200);
  assert.equal(updatedMe.body.displayName, "Administrator");
  assert.equal(updatedMe.body.theme, "dark");
  const avatarBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9hF1sAAAAASUVORK5CYII=", "base64");
  const avatar = await request(server).post("/me/avatar")
    .set("Authorization", adminToken)
    .attach("file", avatarBytes, { filename: "avatar.png", contentType: "image/png" }).expect(201);
  assert.equal(typeof avatar.body.avatarFileId, "string");
  await request(server).get(`/avatars/${avatar.body.avatarFileId}`).expect("Content-Type", /image\/png/).expect(200);
  await request(server).delete("/me/avatar").set("Authorization", adminToken).expect(200);

  const listed = await request(server).get("/admin/users")
    .query({ search: "created@example.com", status: "active", page: 1, pageSize: 10 })
    .set("Authorization", adminToken).expect(200);
  assert.equal(listed.body.total, 1);
  assert.equal(listed.body.items[0].email, "created@example.com");
  const csv = await request(server).get("/admin/users/export")
    .set("Authorization", adminToken).expect(200);
  assert.match(csv.text, /created@example\.com/);
  await request(server).post("/admin/users/bulk")
    .set("Authorization", adminToken)
    .send({ ids: [adminRegistration.body.user.id], action: "suspend" }).expect(400);
  await request(server).post("/admin/users/bulk")
    .set("Authorization", adminToken)
    .send({ ids: [createdLogin.body.user.id], action: "suspend" }).expect(201);
  await request(server).get("/auth/me")
    .set("Authorization", `Bearer ${createdLogin.body.accessToken}`).expect(401);
});
