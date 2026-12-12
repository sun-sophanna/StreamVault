import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";
import type { Permission } from "@streamvault/shared";

@Entity("roles")
export class Role {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ type: "varchar", length: 80, unique: true }) name!: string;
  @Column({ type: "varchar", length: 500, default: "" }) description!: string;
  @Column({ name: "is_system", type: "boolean", default: false }) isSystem!: boolean;
  @Column({ type: "text", array: true, default: () => "'{}'::text[]" }) permissions!: Permission[];
}
