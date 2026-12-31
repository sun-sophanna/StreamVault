import { Column, Entity, PrimaryColumn } from "typeorm";

@Entity("telegram_link_codes")
export class TelegramLinkCode {
  @PrimaryColumn({ type: "varchar", length: 16 })
  code!: string;

  @Column({ name: "user_id", type: "uuid", unique: true })
  userId!: string;

  @Column({ name: "expires_at", type: "timestamptz" })
  expiresAt!: Date;
}
