import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from "typeorm";

@Entity("admin_audit_logs")
@Index("IDX_admin_audit_logs_actor_created", ["actorId", "createdAt"])
export class AuditLog {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "actor_id", type: "uuid" }) actorId!: string;
  @Column({ type: "varchar", length: 80 }) action!: string;
  @Column({ name: "target_type", type: "varchar", length: 50 })
  targetType!: string;
  @Column({ name: "target_id", type: "uuid", nullable: true }) targetId!:
    string | null;
  @Column({ type: "jsonb", default: () => "'{}'::jsonb" }) details!: Record<
    string,
    unknown
  >;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}
