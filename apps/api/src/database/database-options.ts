import { join } from "node:path";
import type { DataSourceOptions } from "typeorm";
import { User } from "../users/user.entity";
import { TelegramChannel } from "../telegram/telegram-channel.entity";
import { TelegramFileChunk } from "../telegram/telegram-file-chunk.entity";
import { TelegramLink } from "../telegram/telegram-link.entity";
import { TelegramLinkCode } from "../telegram/telegram-link-code.entity";
import { Folder } from "../files/folder.entity";
import { FileEntity } from "../files/file.entity";
import { UploadSession } from "../files/upload-session.entity";
import { AuditLog } from "../audit/audit-log.entity";
import { SiteSetting } from "../settings/site-setting.entity";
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
} from "../media/media.entities";

export function databaseOptions(url: string): DataSourceOptions {
  return {
    type: "postgres",
    url,
    uuidExtension: "pgcrypto",
    installExtensions: false,
    entities: [
      User,
      TelegramChannel,
      TelegramFileChunk,
      TelegramLink,
      TelegramLinkCode,
      Folder,
      FileEntity,
      UploadSession,
      AuditLog,
      SiteSetting,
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
    ],
    migrations: [join(__dirname, "migrations", "*.{ts,js}")],
    migrationsRun: false,
    synchronize: false,
  };
}
