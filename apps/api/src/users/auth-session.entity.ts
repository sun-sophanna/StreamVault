import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Entity("auth_sessions")
@Index("IDX_auth_sessions_user", ["userId", "createdAt"])
export class AuthSession {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "user_id", type: "uuid" }) userId!: string;
  @Column({ name: "refresh_token_hash", type: "varchar", nullable: true }) refreshTokenHash!: string | null;
  @Column({ type: "inet", nullable: true }) ip!: string | null;
  @Column({ name: "user_agent", type: "varchar", length: 500, nullable: true }) userAgent!: string | null;
  @Column({ name: "last_used_at", type: "timestamptz", nullable: true }) lastUsedAt!: Date | null;
  @Column({ name: "revoked_at", type: "timestamptz", nullable: true }) revokedAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
}
