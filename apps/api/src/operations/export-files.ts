import "reflect-metadata";
import "dotenv/config";
import { DataSource, MoreThan } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { databaseOptions } from "../database/database-options";
import { TelegramChannel } from "../telegram/telegram-channel.entity";

const columns = [
  "id",
  "name",
  "size",
  "mime",
  "status",
  "source",
  "channelId",
  "telegramChannelId",
  "telegramMessageId",
  "originalChatId",
  "originalMessageId",
] as const;

function csv(value: unknown): string {
  const text = value == null ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const database = new DataSource(databaseOptions(url));
  await database.initialize();
  try {
    process.stdout.write(`${columns.join(",")}\n`);
    const repository = database.getRepository(FileEntity);
    const channels = new Map(
      (await database.getRepository(TelegramChannel).find()).map((channel) => [
        channel.id,
        channel.telegramChannelId,
      ]),
    );
    let cursor = "";
    for (;;) {
      const page = await repository.find({
        where: cursor ? { id: MoreThan(cursor) } : {},
        order: { id: "ASC" },
        take: 500,
      });
      if (page.length === 0) break;
      for (const file of page) {
        const row: Record<string, unknown> = {
          ...file,
          telegramChannelId: file.channelId
            ? channels.get(file.channelId)
            : null,
        };
        process.stdout.write(
          `${columns.map((column) => csv(row[column])).join(",")}\n`,
        );
      }
      cursor = page[page.length - 1]!.id;
    }
  } finally {
    await database.destroy();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : "Export failed"}\n`,
  );
  process.exitCode = 1;
});
