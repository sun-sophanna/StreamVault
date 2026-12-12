import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity("user_avatars")
export class UserAvatar {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "user_id", type: "uuid" }) userId!: string;
  @Column({ type: "varchar", length: 20 }) mime!: string;
  @Column({ type: "bytea" }) data!: Buffer;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
}
