import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from "typeorm";

@Entity("catalog_search_history")
@Index("IDX_catalog_search_history_user_created", ["userId", "createdAt"])
@Index("IDX_catalog_search_history_term_created", [
  "normalizedQuery",
  "createdAt",
])
export class SearchHistory {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "user_id", type: "uuid", nullable: true }) userId!:
    string | null;
  @Column({ type: "varchar", length: 150 }) query!: string;
  @Column({ name: "normalized_query", type: "varchar", length: 150 })
  normalizedQuery!: string;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}
