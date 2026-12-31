import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

export type UserActionTokenKind = "invite" | "reset";

@Entity("user_action_tokens")
@Index("IDX_user_action_tokens_user_kind", ["userId", "kind"])
export class UserActionToken {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "user_id", type: "uuid" }) userId!: string;
  @Column({ type: "varchar", length: 10 }) kind!: UserActionTokenKind;
  @Column({ name: "token_hash", type: "varchar", length: 64, unique: true }) tokenHash!: string;
  @Column({ name: "expires_at", type: "timestamptz" }) expiresAt!: Date;
  @Column({ name: "consumed_at", type: "timestamptz", nullable: true }) consumedAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
}
