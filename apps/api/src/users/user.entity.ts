import { UserLocale, UserRole, type PlayerPreferences } from "@streamvault/shared";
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

  @Column({ name: "password_hash", type: "varchar" })
  passwordHash!: string;

  @Column({
    type: "enum",
    enum: UserRole,
    enumName: "user_role",
    default: UserRole.Viewer,
  })
  role!: UserRole;

  @Column({
    type: "enum",
    enum: UserLocale,
    enumName: "user_locale",
    default: UserLocale.Khmer,
  })
  locale!: UserLocale;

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
