import { createReadStream } from "node:fs";
import { cp, mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export interface HlsAsset {
  stream: Readable;
  length: number;
}
export interface HlsStorageDriver {
  publish(fileId: string, directory: string): Promise<void>;
  read(fileId: string, asset: string): Promise<HlsAsset>;
  internalPath(fileId: string, asset: string): string | null;
}

class LocalHlsStorage implements HlsStorageDriver {
  constructor(private readonly root: string) {}
  async publish(fileId: string, directory: string): Promise<void> {
    await mkdir(this.root, { recursive: true });
    const staging = join(this.root, `.${fileId}-${randomUUID()}`);
    const destination = join(this.root, fileId);
    const previous = join(this.root, `.${fileId}-previous-${randomUUID()}`);
    let movedPrevious = false;
    try {
      await cp(directory, staging, { recursive: true });
      await rename(destination, previous)
        .then(() => {
          movedPrevious = true;
        })
        .catch((error: NodeJS.ErrnoException) => {
          if (error.code !== "ENOENT") throw error;
        });
      await rename(staging, destination);
      if (movedPrevious)
        await rm(previous, { recursive: true, force: true }).catch(
          () => undefined,
        );
    } catch (error) {
      if (movedPrevious)
        await rename(previous, destination).catch(() => undefined);
      throw error;
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }
  async read(fileId: string, asset: string): Promise<HlsAsset> {
    const path = join(this.root, fileId, asset);
    const info = await stat(path);
    if (!info.isFile()) throw new Error("HLS asset is not a file");
    return { stream: createReadStream(path), length: info.size };
  }
  internalPath(fileId: string, asset: string): string {
    return `/_hls_internal/${fileId}/${asset}`;
  }
}

class S3HlsStorage implements HlsStorageDriver {
  private readonly client: S3Client;
  constructor(
    private readonly bucket: string,
    private readonly prefix: string,
    region: string,
    endpoint: string,
    accessKeyId: string,
    secretAccessKey: string,
  ) {
    this.client = new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  private key(fileId: string, asset: string): string {
    return [this.prefix, fileId, asset].filter(Boolean).join("/");
  }
  async publish(fileId: string, directory: string): Promise<void> {
    const prefix = this.key(fileId, "");
    let continuationToken: string | undefined;
    const existingKeys: Array<{ Key: string }> = [];
    do {
      const listed = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: `${prefix}/`,
          ContinuationToken: continuationToken,
        }),
      );
      existingKeys.push(
        ...(listed.Contents?.flatMap((item) =>
          item.Key ? [{ Key: item.Key }] : [],
        ) ?? []),
      );
      continuationToken = listed.NextContinuationToken;
    } while (continuationToken);
    for (let index = 0; index < existingKeys.length; index += 1000) {
      await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: existingKeys.slice(index, index + 1000) },
        }),
      );
    }
    const upload = async (path: string, relative: string): Promise<void> => {
      for (const entry of await readdir(path, { withFileTypes: true })) {
        const nextPath = join(path, entry.name);
        const nextRelative = [relative, entry.name].filter(Boolean).join("/");
        if (entry.isDirectory()) await upload(nextPath, nextRelative);
        else if (entry.isFile()) {
          const size = (await stat(nextPath)).size;
          await this.client.send(
            new PutObjectCommand({
              Bucket: this.bucket,
              Key: this.key(fileId, nextRelative),
              Body: createReadStream(nextPath),
              ContentLength: size,
              ContentType: nextRelative.endsWith(".m3u8")
                ? "application/vnd.apple.mpegurl"
                : "video/mp2t",
            }),
          );
        }
      }
    };
    await upload(directory, "");
  }
  async read(fileId: string, asset: string): Promise<HlsAsset> {
    const object = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: this.key(fileId, asset),
      }),
    );
    if (!(object.Body instanceof Readable))
      throw new Error("S3 returned an unsupported HLS body");
    return { stream: object.Body, length: object.ContentLength ?? 0 };
  }
  internalPath(): null {
    return null;
  }
}

@Injectable()
export class HlsStorageService implements HlsStorageDriver {
  private readonly driver: HlsStorageDriver;
  constructor(@Inject(ConfigService) config: ConfigService) {
    if (config.getOrThrow<string>("HLS_STORAGE_DRIVER") === "s3") {
      this.driver = new S3HlsStorage(
        config.getOrThrow<string>("HLS_S3_BUCKET"),
        (config.get<string>("HLS_S3_PREFIX") ?? "hls").replace(
          /^\/+|\/+$/g,
          "",
        ),
        config.getOrThrow<string>("HLS_S3_REGION"),
        config.getOrThrow<string>("HLS_S3_ENDPOINT"),
        config.getOrThrow<string>("HLS_S3_ACCESS_KEY_ID"),
        config.getOrThrow<string>("HLS_S3_SECRET_ACCESS_KEY"),
      );
    } else
      this.driver = new LocalHlsStorage(
        resolve(config.getOrThrow<string>("HLS_STORAGE_PATH")),
      );
  }
  publish(fileId: string, directory: string): Promise<void> {
    return this.driver.publish(fileId, directory);
  }
  read(fileId: string, asset: string): Promise<HlsAsset> {
    return this.driver.read(fileId, asset);
  }
  internalPath(fileId: string, asset: string): string | null {
    return this.driver.internalPath(fileId, asset);
  }
}
