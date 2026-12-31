import assert from "node:assert/strict";
import test from "node:test";
import { HealthStatus } from "@streamvault/shared";
import { HealthController } from "./health.controller";

test("liveness endpoint reports a healthy status", () => {
  assert.deepEqual(
    new HealthController({
      readiness: async () => ({ status: "healthy", checks: {} }),
    } as never).live(),
    {
      status: HealthStatus.Healthy,
    },
  );
});
