import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { User } from "../users/user.entity";
import { AdminMediaController } from "./admin-media.controller";
import { AdminRichMediaController } from "./admin-rich-media.controller";
import { CatalogController } from "./catalog.controller";
import {
  Episode,
  EpisodeTranslation,
  Collection,
  CollectionMedia,
  CollectionTranslation,
  Favorite,
  Genre,
  GenreTranslation,
  Media,
  MediaImage,
  MediaImageTranslation,
  MediaPerson,
  MediaTranslation,
  Person,
  PersonTranslation,
  Season,
  Subtitle,
  Tag,
  TagTranslation,
  WatchProgress,
} from "./media.entities";
import { MediaService } from "./media.service";
import { MediaPublishingService } from "./media-publishing.service";
import { RichMediaService } from "./rich-media.service";
import { WatchController } from "./watch.controller";
import { AuditModule } from "../audit/audit.module";
import { JobsModule } from "../jobs/jobs.module";
import { MediaPrefillService } from "./media-prefill.service";
import { MediaPrefillController } from "./media-prefill.controller";
import { TmdbMatchService } from "./tmdb-match.service";
import { TimelineService } from "./timeline.service";
import { SettingsModule } from "../settings/settings.module";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Media,
      MediaTranslation,
      MediaImage,
      MediaImageTranslation,
      MediaPerson,
      Person,
      PersonTranslation,
      Tag,
      TagTranslation,
      Collection,
      CollectionTranslation,
      CollectionMedia,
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
    JobsModule,
    SettingsModule,
  ],
  controllers: [
    CatalogController,
    WatchController,
    AdminMediaController,
    AdminRichMediaController,
    MediaPrefillController,
  ],
  providers: [MediaService, RichMediaService, MediaPublishingService, MediaPrefillService, TmdbMatchService, TimelineService],
  exports: [MediaService],
})
export class MediaModule {}
