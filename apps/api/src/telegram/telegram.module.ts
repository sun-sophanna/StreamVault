import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../users/user.entity";
import { FileEntity } from "../files/file.entity";
import { Folder } from "../files/folder.entity";
import { TelegramChannel } from "./telegram-channel.entity";
import { TelegramFileChunk } from "./telegram-file-chunk.entity";
import { BotTelegramService } from "./bot-telegram.service";
import { TelegramController } from "./telegram.controller";
import { TelegramService } from "./telegram.service";
import { TelegramLink } from "./telegram-link.entity";
import { TelegramLinkCode } from "./telegram-link-code.entity";
import { TelegramLinkService } from "./telegram-link.service";
import { TelegramLinkController } from "./telegram-link.controller";
import { MediaIndexService } from "./media-index.service";
import { TelegramBotService } from "./telegram-bot.service";
import { TelegramWebhookController } from "./telegram-webhook.controller";
import { TelegramImportService } from "./telegram-import.service";
import { TelegramImportQueue } from "./telegram-import.queue";
import { TelegramImportController } from "./telegram-import.controller";
import { TelegramRateLimiter } from "./telegram-rate-limiter.service";
import { TelegramStorageListener } from "./telegram-storage-listener.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TelegramChannel,
      TelegramFileChunk,
      TelegramLink,
      TelegramLinkCode,
      FileEntity,
      Folder,
      User,
    ]),
    JwtModule.register({}),
  ],
  controllers: [
    TelegramController,
    TelegramLinkController,
    TelegramWebhookController,
    TelegramImportController,
  ],
  providers: [
    TelegramService,
    BotTelegramService,
    TelegramLinkService,
    MediaIndexService,
    TelegramBotService,
    TelegramImportService,
    TelegramImportQueue,
    TelegramRateLimiter,
    TelegramStorageListener,
  ],
  exports: [TelegramService, MediaIndexService, TelegramImportService, TelegramImportQueue, TelegramRateLimiter],
})
export class TelegramModule {}
