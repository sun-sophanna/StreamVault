import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";
import { TelegramChannelKind } from "@streamvault/shared";

@Entity("telegram_channels")
export class TelegramChannel {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ name: "telegram_channel_id", type: "bigint", unique: true })
  telegramChannelId!: string;

  @Column({ name: "access_hash", type: "bigint", nullable: true })
  accessHash!: string | null;

  @Column({ type: "varchar", length: 255 })
  title!: string;

  @Column({ name: "used_bytes", type: "bigint", default: "0" })
  usedBytes!: string;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive!: boolean;

  @Column({
    type: "enum",
    enum: TelegramChannelKind,
    enumName: "telegram_channel_kind",
    default: TelegramChannelKind.Storage,
  })
  kind!: TelegramChannelKind;
}
