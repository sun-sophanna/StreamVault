import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { User } from "../users/user.entity";
import { AdminMediaController } from "./admin-media.controller";
import { CatalogController } from "./catalog.controller";
import {
  Episode,
  EpisodeTranslation,
  Favorite,
  Genre,
  GenreTranslation,
  Media,
  MediaTranslation,
  Season,
  Subtitle,
  WatchProgress,
} from "./media.entities";
import { MediaService } from "./media.service";
import { WatchController } from "./watch.controller";
import { AuditModule } from "../audit/audit.module";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Media,
      MediaTranslation,
      Genre,
      GenreTranslation,
      Season,
      Episode,
      EpisodeTranslation,
      Subtitle,
      Favorite,
      WatchProgress,
    ]),
    JwtModule.register({}),
    AuthModule,
    AuditModule,
  ],
  controllers: [CatalogController, WatchController, AdminMediaController],
  providers: [MediaService],
})
export class MediaModule {}
