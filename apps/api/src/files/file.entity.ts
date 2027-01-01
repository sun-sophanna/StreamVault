import { FileSource, FileStatus, HlsStatus } from "@streamvault/shared";
import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from "typeorm";

export interface FileVideoMetadata {
  blurhash?: string;
  generatedFrameJobId?: string;
  durationSec?: number;
  width?: number;
  height?: number;
  size?: number;
  fileName?: string;
  caption?: string;
  videoCodec?: string;
  audioCodec?: string;
  bitrate?: number;
  formatName?: string;
  formatTags?: Record<string, string>;
  audioLanguages?: string[];
  subtitleLanguages?: string[];
  source?: "telegram" | "probe";
  probedAt?: string;
}

@Entity("files")
@Index("IDX_files_channel_unique", ["channelId", "telegramUniqueId"], {
  unique: true,
  where: '"deleted_at" IS NULL',
})
export class FileEntity {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 255 })
  name!: string;

  @Column({ type: "bigint" })
  size!: string;

  @Column({ type: "varchar", length: 255 })
  mime!: string;

  @Column({ name: "folder_id", type: "uuid", nullable: true })
  folderId!: string | null;

  @Column({ name: "channel_id", type: "uuid", nullable: true })
  channelId!: string | null;

  @Column({ name: "telegram_message_id", type: "integer", nullable: true })
  telegramMessageId!: number | null;

  @Column({
    type: "enum",
    enum: FileStatus,
    enumName: "file_status",
    default: FileStatus.Uploading,
  })
  status!: FileStatus;

  @Column({
    name: "hls_status",
    type: "enum",
    enum: HlsStatus,
    enumName: "hls_status",
    default: HlsStatus.None,
  })
  hlsStatus!: HlsStatus;

  @Column({ type: "char", length: 64, nullable: true })
  checksum!: string | null;

  @Column({ name: "duration_sec", type: "integer", nullable: true })
  durationSec!: number | null;

  @Column({ name: "thumbnail_file_id", type: "uuid", nullable: true })
  thumbnailFileId!: string | null;

  @Column({ name: "poster_file_id", type: "uuid", nullable: true })
  posterFileId!: string | null;

  @Column({ name: "video_codec", type: "varchar", length: 100, nullable: true })
  videoCodec!: string | null;

  @Column({ type: "jsonb", default: () => "'{}'::jsonb" })
  metadata!: FileVideoMetadata;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;

  @DeleteDateColumn({ name: "deleted_at", type: "timestamptz", nullable: true })
  deletedAt!: Date | null;

  @Column({
    type: "enum",
    enum: FileSource,
    enumName: "file_source",
    default: FileSource.Upload,
  })
  source!: FileSource;

  @Column({ name: "original_chat_id", type: "varchar", nullable: true })
  originalChatId!: string | null;

  @Column({ name: "original_message_id", type: "integer", nullable: true })
  originalMessageId!: number | null;

  @Column({ name: "telegram_unique_id", type: "varchar", nullable: true })
  telegramUniqueId!: string | null;

  @Column({ name: "telegram_file_id", type: "varchar", nullable: true })
  telegramFileId!: string | null;

  @Column({ name: "is_reference", type: "boolean", default: false })
  isReference!: boolean;

  @Column({ type: "text", nullable: true })
  caption!: string | null;

  @Column({ type: "integer", nullable: true })
  width!: number | null;

  @Column({ type: "integer", nullable: true })
  height!: number | null;
}
