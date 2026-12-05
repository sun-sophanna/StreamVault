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
