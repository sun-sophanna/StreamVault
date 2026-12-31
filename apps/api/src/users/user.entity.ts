import { UserCreatedVia, UserLocale, UserRole, UserStatus, type PlayerPreferences } from "@streamvault/shared";
import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("users")
export class User {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 320, unique: true })
  email!: string;

  @Column({ name: "display_name", type: "varchar", length: 160, nullable: true })
  displayName!: string | null;

  @Column({ name: "avatar_file_id", type: "uuid", nullable: true })
  avatarFileId!: string | null;

  @Column({ type: "varchar", length: 40, nullable: true })
  phone!: string | null;

  @Column({ name: "password_hash", type: "varchar" })
  passwordHash!: string;

  @Column({
    type: "enum",
    enum: UserRole,
    enumName: "user_role",
    default: UserRole.Viewer,
  })
  role!: UserRole;

  @Column({ name: "role_id", type: "uuid", nullable: true })
  roleId!: string | null;

  @Column({ type: "enum", enum: UserStatus, enumName: "user_status", default: UserStatus.Active })
  status!: UserStatus;

  @Column({ name: "status_reason", type: "varchar", length: 500, nullable: true })
  statusReason!: string | null;

  @Column({ name: "status_until", type: "timestamptz", nullable: true })
  statusUntil!: Date | null;

  @Column({ name: "last_login_at", type: "timestamptz", nullable: true })
  lastLoginAt!: Date | null;

  @Column({ name: "last_login_ip", type: "inet", nullable: true })
  lastLoginIp!: string | null;

  @Column({ name: "email_verified_at", type: "timestamptz", nullable: true })
  emailVerifiedAt!: Date | null;

  @Column({ name: "telegram_user_id", type: "bigint", nullable: true, unique: true })
  telegramUserId!: string | null;

  @Column({ name: "telegram_episode_alerts_at", type: "timestamptz", nullable: true })
  telegramEpisodeAlertsAt!: Date | null;

  @Column({ name: "created_via", type: "enum", enum: UserCreatedVia, enumName: "user_created_via", default: UserCreatedVia.Email })
  createdVia!: UserCreatedVia;

  @Column({ name: "must_change_password", type: "boolean", default: false })
  mustChangePassword!: boolean;

  @Column({ name: "auth_token_version", type: "integer", default: 0 })
  authTokenVersion!: number;

  @Column({
    type: "enum",
    enum: UserLocale,
    enumName: "user_locale",
    default: UserLocale.Khmer,
  })
  locale!: UserLocale;

  @Column({ type: "varchar", length: 10, default: "system" })
  theme!: "system" | "light" | "dark";

  @Column({ name: "refresh_token_hash", type: "varchar", nullable: true })
  refreshTokenHash!: string | null;

  @Column({ name: "player_preferences", type: "jsonb", default: () => "'{}'::jsonb" })
  playerPreferences!: Partial<PlayerPreferences>;

  @Column({ name: "disabled_at", type: "timestamptz", nullable: true })
  disabledAt!: Date | null;

  @DeleteDateColumn({ name: "deleted_at", type: "timestamptz", nullable: true })
  deletedAt!: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}
