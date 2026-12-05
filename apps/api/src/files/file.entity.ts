import { FileStatus } from "@streamvault/shared";
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from "typeorm";

@Entity("files")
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

  @Column({ type: "char", length: 64, nullable: true })
  checksum!: string | null;

  @Column({ name: "duration_sec", type: "integer", nullable: true })
  durationSec!: number | null;

  @Column({ name: "thumbnail_file_id", type: "uuid", nullable: true })
  thumbnailFileId!: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}
