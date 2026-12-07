import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rename, stat, unlink, utimes } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class RangeCacheService {
  private readonly directory: string;
  private readonly maxBytes: number;
  private readonly maxEntryBytes = 8 * 1024 * 1024;

  constructor(@Inject(ConfigService) config: ConfigService) {
    this.directory =
      config.get<string>("STREAM_CACHE_DIR") ??
      join(process.cwd(), ".data", "stream-cache");
    this.maxBytes = Math.floor(
      config.get<number>("STREAM_CACHE_GB", 1) * 1024 ** 3,
    );
  }

  async read(
    key: string,
    length: number,
    create: () => Promise<Readable>,
    signal: AbortSignal,
  ): Promise<Readable> {
    if (
      this.maxBytes === 0 ||
      length > Math.min(this.maxEntryBytes, this.maxBytes)
    )
      return create();
    await mkdir(this.directory, { recursive: true });
    const path = join(
      this.directory,
      createHash("sha256").update(key).digest("hex"),
    );
    const existing = await stat(path).catch(() => null);
    if (existing?.size === length) {
      const now = new Date();
      await utimes(path, now, now).catch(() => undefined);
      return createReadStream(path);
    }
    const temporary = `${path}.${randomUUID()}.tmp`;
    const source = await create();
    try {
      await pipeline(source, createWriteStream(temporary), { signal });
      if ((await stat(temporary)).size !== length)
        throw new Error("Short Telegram download");
      await rename(temporary, path);
      await this.evict();
      return createReadStream(path);
    } catch (error) {
      source.destroy();
      await unlink(temporary).catch(() => undefined);
      throw error;
    }
  }

  private async evict(): Promise<void> {
    const names = await readdir(this.directory);
    const entries = await Promise.all(
      names
        .filter((name) => /^[a-f0-9]{64}$/.test(name))
        .map(async (name) => {
          const path = join(this.directory, name);
          const info = await stat(path).catch(() => null);
          return info ? { path, size: info.size, time: info.mtimeMs } : null;
        }),
    );
    const valid = entries.filter(
      (entry): entry is NonNullable<typeof entry> => entry !== null,
    );
    let total = valid.reduce((sum, entry) => sum + entry.size, 0);
    for (const entry of valid.sort((a, b) => a.time - b.time)) {
      if (total <= this.maxBytes) break;
      await unlink(entry.path).catch(() => undefined);
      total -= entry.size;
    }
  }
}
