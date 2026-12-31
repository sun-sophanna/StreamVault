import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { ConfigService } from "@nestjs/config";
import { HlsStorageService } from "../src/jobs/hls-storage.service";

test("local HLS storage publishes a file directory and replaces old segments", async () => {
  const root = await mkdtemp(join(tmpdir(), "streamvault-hls-storage-test-"));
  try {
    const first = join(root, "first");
    const second = join(root, "second");
    await mkdir(join(first, "480p"), { recursive: true });
    await mkdir(join(second, "480p"), { recursive: true });
    await writeFile(join(first, "480p", "segment_00000.ts"), "first");
    await writeFile(join(second, "480p", "segment_00000.ts"), "second");
    const config = {
      getOrThrow: (key: string) =>
        key === "HLS_STORAGE_DRIVER" ? "local" : root,
    } as ConfigService;
    const storage = new HlsStorageService(config);
    await storage.publish("file-id", first);
    await storage.publish("file-id", second);
    const asset = await storage.read("file-id", "480p/segment_00000.ts");
    let content = "";
    for await (const chunk of asset.stream)
      content += Buffer.from(chunk).toString("utf8");
    assert.equal(content, "second");
    assert.equal(asset.length, 6);
    assert.equal(
      storage.internalPath("file-id", "480p/segment_00000.ts"),
      "/_hls_internal/file-id/480p/segment_00000.ts",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
