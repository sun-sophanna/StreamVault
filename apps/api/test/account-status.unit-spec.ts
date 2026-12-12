import assert from "node:assert/strict";
import { test } from "node:test";
import { UserStatus } from "@streamvault/shared";
import { isAccountBlocked } from "../src/auth/account-status";

test("suspensions and bans block access, including legacy disabled accounts", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  assert.equal(isAccountBlocked({ status: UserStatus.Active, statusUntil: null, disabledAt: null }, now), false);
  assert.equal(isAccountBlocked({ status: UserStatus.Active, statusUntil: null, disabledAt: now }, now), true);
  assert.equal(isAccountBlocked({ status: UserStatus.Banned, statusUntil: null, disabledAt: null }, now), true);
  assert.equal(isAccountBlocked({ status: UserStatus.Suspended, statusUntil: null, disabledAt: null }, now), true);
  assert.equal(isAccountBlocked({ status: UserStatus.Suspended, statusUntil: new Date("2026-12-13T12:00:00Z"), disabledAt: now }, now), true);
  assert.equal(isAccountBlocked({ status: UserStatus.Suspended, statusUntil: new Date("2026-12-11T12:00:00Z"), disabledAt: now }, now), false);
});
