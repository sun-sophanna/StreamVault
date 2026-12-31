import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

export enum UploadStatus {
  Receiving = "receiving",
  Queued = "queued",
  Complete = "complete",
  Failed = "failed",
}

@Entity("upload_sessions")
export class UploadSession {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ name: "owner_id", type: "uuid" })
  ownerId!: string;

  @Column({ type: "varchar", length: 255 })
  name!: string;

  @Column({ type: "bigint" })
  size!: string;

  @Column({ type: "varchar", length: 255 })
  mime!: string;

  @Column({ name: "folder_id", type: "uuid", nullable: true })
  folderId!: string | null;

  @Column({ name: "album_id", type: "uuid", nullable: true })
  albumId!: string | null;

  @Column({ name: "destination_chat_id", type: "varchar", length: 80, nullable: true })
  destinationChatId!: string | null;

  @Column({ name: "topic_id", type: "integer", nullable: true })
  topicId!: number | null;

  @Column({ name: "duplicate_file_id", type: "uuid", nullable: true })
  duplicateFileId!: string | null;

  @Column({ name: "keep_original", type: "boolean", default: true })
  keepOriginal!: boolean;

  @Column({ name: "received_bytes", type: "bigint", default: "0" })
  receivedBytes!: string;

  @Column({ name: "temp_path", type: "varchar" })
  tempPath!: string;

  @Column({
    type: "enum",
    enum: UploadStatus,
    enumName: "upload_status",
    default: UploadStatus.Receiving,
  })
  status!: UploadStatus;

  @Column({ name: "file_id", type: "uuid", nullable: true })
  fileId!: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}
