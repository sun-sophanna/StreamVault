import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Entity("job_records")
@Index(["queue", "bullJobId"], { unique: true })
export class JobRecord {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ type: "varchar", length: 120 }) queue!: string;
  @Column({ name: "bull_job_id", type: "varchar", length: 160 }) bullJobId!: string;
  @Column({ type: "varchar", length: 80 }) type!: string;
  @Column({ name: "target_id", type: "varchar", length: 160, nullable: true }) targetId!: string | null;
  @Column({ type: "varchar", length: 24, default: "waiting" }) status!: string;
  @Column({ type: "integer", default: 0 }) progress!: number;
  @Column({ type: "varchar", length: 240, nullable: true }) error!: string | null;
  @Column({ type: "integer", default: 0 }) attempts!: number;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @Column({ name: "started_at", type: "timestamptz", nullable: true }) startedAt!: Date | null;
  @Column({ name: "finished_at", type: "timestamptz", nullable: true }) finishedAt!: Date | null;
}
