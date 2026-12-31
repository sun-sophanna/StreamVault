import { join } from "node:path";
import type { DataSourceOptions } from "typeorm";
import { User } from "../users/user.entity";
import { Role } from "../users/role.entity";
import { AuthSession } from "../users/auth-session.entity";
import { UserActionToken } from "../users/user-action-token.entity";
import { UserAvatar } from "../users/user-avatar.entity";
import { TelegramChannel } from "../telegram/telegram-channel.entity";
import { TelegramFileChunk } from "../telegram/telegram-file-chunk.entity";
import { TelegramLink } from "../telegram/telegram-link.entity";
import { TelegramLinkCode } from "../telegram/telegram-link-code.entity";
import { Folder } from "../files/folder.entity";
import { FileEntity } from "../files/file.entity";
import { UploadSession } from "../files/upload-session.entity";
import { AuditLog } from "../audit/audit-log.entity";
import { SiteSetting } from "../settings/site-setting.entity";
import { SearchHistory } from "../search/search-history.entity";
import { PlayEvent } from "../media/play-event.entity";
import { JobRecord } from "../jobs/job-record.entity";
import { AlbumCategory, AlbumCategoryMap, AlbumEntity, AlbumItem, AlbumModel } from "../albums/album.entities";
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
} from "../media/media.entities";

export function databaseOptions(url: string): DataSourceOptions {
  return {
    type: "postgres",
    url,
    uuidExtension: "pgcrypto",
    installExtensions: false,
    entities: [
      User,
      Role,
      AuthSession,
      UserActionToken,
      UserAvatar,
      TelegramChannel,
      TelegramFileChunk,
      TelegramLink,
      TelegramLinkCode,
      Folder,
      FileEntity,
      UploadSession,
      AuditLog,
      SiteSetting,
      SearchHistory,
      PlayEvent,
      JobRecord,
      AlbumModel,
      AlbumCategory,
      AlbumEntity,
      AlbumCategoryMap,
      AlbumItem,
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
    ],
    migrations: [join(__dirname, "migrations", "*.{ts,js}")],
    migrationsRun: false,
    synchronize: false,
  };
}
