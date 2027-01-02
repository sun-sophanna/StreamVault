import assert from "node:assert/strict";
import { test } from "node:test";
import { accessKeyMatches, newClaims, sha256, signToken, verifyToken } from "./auth";

const secret = "test-only-secret-with-more-than-32-characters";

test("personal access key requires a long secret and its stored SHA-256 digest", async () => {
  const key = "test-owner-access-key-with-32-plus-chars";
  const digest = await sha256(key);
  assert.equal(await accessKeyMatches(key, digest), true);
  assert.equal(await accessKeyMatches("short", digest), false);
  assert.equal(await accessKeyMatches(`${key}x`, digest), false);
});

test("personal tokens reject tampering, expiry and the wrong token purpose", async () => {
  const claims = newClaims("owner-id", "session-id", 2, "access");
  const token = await signToken(claims, secret);
  assert.deepEqual(await verifyToken(token, secret, "access"), claims);
  assert.equal(await verifyToken(`${token}x`, secret, "access"), null);
  assert.equal(await verifyToken(token, secret, "refresh"), null);
  assert.equal(await verifyToken(await signToken({ ...claims, exp: 1 }, secret), secret, "access"), null);
});
