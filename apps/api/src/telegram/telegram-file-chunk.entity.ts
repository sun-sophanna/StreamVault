import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Entity("telegram_file_chunks")
@Index(
  "IDX_telegram_file_chunks_root_part",
  ["channelId", "rootMessageId", "partIndex"],
  { unique: true },
)
export class TelegramFileChunk {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ name: "channel_id", type: "uuid" })
  channelId!: string;

  @Column({ name: "root_message_id", type: "integer" })
  rootMessageId!: number;

  @Column({ name: "part_index", type: "integer" })
  partIndex!: number;

  @Column({ name: "message_id", type: "integer" })
  messageId!: number;

  @Column({ name: "file_id", type: "varchar" })
  fileId!: string;

  @Column({ name: "start_byte", type: "bigint" })
  startByte!: string;

  @Column({ name: "size_bytes", type: "integer" })
  sizeBytes!: number;
}
