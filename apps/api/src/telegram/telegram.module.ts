import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../users/user.entity";
import { TelegramChannel } from "./telegram-channel.entity";
import { TelegramFileChunk } from "./telegram-file-chunk.entity";
import { BotTelegramService } from "./bot-telegram.service";
import { TelegramController } from "./telegram.controller";
import { TelegramService } from "./telegram.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([TelegramChannel, TelegramFileChunk, User]),
    JwtModule.register({}),
  ],
  controllers: [TelegramController],
  providers: [TelegramService, BotTelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}
