import { Column, Entity, PrimaryColumn, UpdateDateColumn } from "typeorm";
import type { SiteSettingsGroups } from "@streamvault/shared";

@Entity("site_settings")
export class SiteSetting {
  @PrimaryColumn({ type: "integer" }) id!: number;
  @Column({ type: "integer", default: 1 }) version!: number;
  @Column({ type: "jsonb" }) groups!: SiteSettingsGroups;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}
