import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { test } from "node:test";
import { ConfigService } from "@nestjs/config";
import { DataSource } from "typeorm";
import { databaseOptions } from "../src/database/database-options";
import { BotTelegramService } from "../src/telegram/bot-telegram.service";
import { TelegramChannel } from "../src/telegram/telegram-channel.entity";
import { TelegramFileChunk } from "../src/telegram/telegram-file-chunk.entity";
import { TelegramService } from "../src/telegram/telegram.service";

test(
  "Telegram upload, middle range download, and delete",
  {
    skip: process.env.TELEGRAM_LIVE_TEST !== "1",
  },
  async () => {
    const databaseUrl = process.env.DATABASE_URL;
    assert.ok(
      databaseUrl,
      "Set DATABASE_URL for the Telegram integration test",
    );
    const database = new DataSource(databaseOptions(databaseUrl));
    await database.initialize();
    const config = new ConfigService(process.env);
    const bot = new BotTelegramService(
      database.getRepository(TelegramChannel),
      database.getRepository(TelegramFileChunk),
      config,
    );
    const service = new TelegramService(
      database.getRepository(TelegramChannel),
      config,
      bot,
    );
    const channelId =
      process.env.TELEGRAM_TEST_CHANNEL_ID ??
      (await service.pickChannel(5 * 1024 * 1024)).id;
    let messageId: number | undefined;
    try {
      const original = randomBytes(5 * 1024 * 1024);
      messageId = await service.uploadStream(
        channelId,
        Readable.from([original]),
        "streamvault-integration.bin",
        original.length,
        "application/octet-stream",
      );
      const start = 1024 * 1024 + 123;
      const end = 3 * 1024 * 1024 + 456;
      const stream = await service.downloadRange(
        channelId,
        messageId,
        start,
        end,
      );
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(Buffer.from(chunk));
      assert.deepEqual(
        Buffer.concat(chunks),
        original.subarray(start, end + 1),
      );
    } finally {
      if (messageId !== undefined)
        await service.deleteMessage(channelId, messageId);
      await service.onModuleDestroy();
      await database.destroy();
    }
  },
);
