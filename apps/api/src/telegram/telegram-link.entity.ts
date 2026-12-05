import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from "typeorm";

@Entity("telegram_links")
export class TelegramLink {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ name: "user_id", type: "uuid", unique: true })
  userId!: string;

  @Column({ name: "telegram_user_id", type: "bigint", unique: true })
  telegramUserId!: string;

  @CreateDateColumn({ name: "linked_at", type: "timestamptz" })
  linkedAt!: Date;
}
