import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigService } from "@nestjs/config";
import { HlsStatus } from "@streamvault/shared";
import { DataSource } from "typeorm";
import { FileEntity } from "../src/files/file.entity";
import { JobRecord } from "../src/jobs/job-record.entity";
import { JobTrackerService, safeJobError } from "../src/jobs/job-tracker.service";

function record(overrides: Partial<JobRecord> = {}): JobRecord {
  return { id: "record-id", queue: "queue", bullJobId: "job-id", type: "import", targetId: null,
    status: "waiting", progress: 0, error: null, attempts: 0, createdAt: new Date(), startedAt: null, finishedAt: null,
    ...overrides } as JobRecord;
}

test("completed queue event persists progress and finish time", async () => {
  const saved: JobRecord[] = [];
  const row = record();
  const db = { getRepository: () => ({ findOneBy: async () => row, save: async (value: JobRecord) => { saved.push({ ...value }); } }) } as unknown as DataSource;
  const tracker = new JobTrackerService(db, new ConfigService());
  await tracker.transition("queue", "job-id", "active", 30, 1);
  await tracker.transition("queue", "job-id", "completed", 100, 1);
  assert.equal(saved[0]?.status, "active");
  assert.ok(saved[0]?.startedAt);
  assert.equal(saved[1]?.status, "completed");
  assert.equal(saved[1]?.progress, 100);
  assert.ok(saved[1]?.finishedAt);
});

test("failed HLS queue event persists a safe error and marks the file failed", async () => {
  const row = record({ type: "transcode-hls", targetId: "file-id" });
  const fileUpdates: Array<{ id: string; status: HlsStatus }> = [];
  const db = { getRepository: (entity: unknown) => entity === JobRecord ? {
    findOneBy: async () => row, save: async () => undefined,
  } : entity === FileEntity ? {
    update: async (id: string, value: { hlsStatus: HlsStatus }) => { fileUpdates.push({ id, status: value.hlsStatus }); },
  } : null } as unknown as DataSource;
  const tracker = new JobTrackerService(db, new ConfigService());
  await tracker.transition("queue", "job-id", "failed", 42, 3, safeJobError(new Error("Video dimensions are unavailable")));
  assert.equal(row.status, "failed");
  assert.equal(row.error, "Video dimensions are unavailable");
  assert.equal(row.attempts, 3);
  assert.ok(row.finishedAt);
  assert.deepEqual(fileUpdates, [{ id: "file-id", status: HlsStatus.Failed }]);
  assert.equal(safeJobError("https://example.test/?token=secret"), "Job failed during processing");
});
