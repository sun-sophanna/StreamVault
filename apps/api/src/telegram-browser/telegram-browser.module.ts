import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { MediaModule } from "../media/media.module";
import { TelegramModule } from "../telegram/telegram.module";
import { TelegramBrowserController } from "./telegram-browser.controller";
import { TelegramBrowserImageController } from "./telegram-browser-image.controller";
import { TelegramBrowserService } from "./telegram-browser.service";
import { User } from "../users/user.entity";

@Module({ imports: [AuthModule, TelegramModule, MediaModule, JwtModule.register({}), TypeOrmModule.forFeature([User])],
  controllers: [TelegramBrowserController, TelegramBrowserImageController], providers: [TelegramBrowserService] })
export class TelegramBrowserModule {}
