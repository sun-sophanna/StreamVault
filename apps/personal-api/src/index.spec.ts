import assert from "node:assert/strict";
import { test } from "node:test";
import app from "./index";
import type { PersonalBindings } from "./types";

const env: PersonalBindings = {
  DATABASE_URL: "postgresql://unused:unused@localhost/unused",
  PERSONAL_OWNER_USER_ID: "00000000-0000-4000-8000-000000000001",
  PERSONAL_ACCESS_KEY_SHA256: "a".repeat(64),
  PERSONAL_TOKEN_SECRET: "test-only-secret-with-more-than-32-characters",
  ALLOWED_ORIGIN: "https://example.test",
};

test("personal endpoints require a verified owner before database access", async () => {
  const response = await app.request("/albums", {}, env);
  assert.equal(response.status, 401);
});

test("personal API rejects cross-origin browser requests", async () => {
  const response = await app.request("/auth/login", { method: "OPTIONS", headers: { Origin: "https://untrusted.test" } }, env);
  assert.equal(response.status, 403);
});
