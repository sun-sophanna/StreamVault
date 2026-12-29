import { Column, CreateDateColumn, DeleteDateColumn, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import type { LocalizedText } from "@streamvault/shared";

export type AlbumStatus = "draft" | "scheduled" | "published" | "hidden";
export type AlbumItemKind = "image" | "video";

@Entity("album_models")
export class AlbumModel {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ type: "varchar", length: 160, unique: true }) slug!: string;
  @Column({ type: "jsonb" }) name!: LocalizedText;
  @Column({ type: "jsonb", default: () => "'{\"km\":\"\",\"en\":\"\"}'::jsonb" }) bio!: LocalizedText;
  @Column({ name: "avatar_file_id", type: "uuid", nullable: true }) avatarFileId!: string | null;
  @Column({ name: "cover_file_id", type: "uuid", nullable: true }) coverFileId!: string | null;
  @Column({ type: "varchar", length: 20, default: "draft" }) status!: "draft" | "published";
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" }) updatedAt!: Date;
  @DeleteDateColumn({ name: "deleted_at", type: "timestamptz", nullable: true }) deletedAt!: Date | null;
}

@Entity("album_categories")
export class AlbumCategory {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ type: "varchar", length: 160, unique: true }) slug!: string;
  @Column({ type: "jsonb" }) name!: LocalizedText;
  @Column({ name: "cover_file_id", type: "uuid", nullable: true }) coverFileId!: string | null;
  @Column({ type: "varchar", length: 20, default: "draft" }) status!: "draft" | "published";
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" }) updatedAt!: Date;
  @DeleteDateColumn({ name: "deleted_at", type: "timestamptz", nullable: true }) deletedAt!: Date | null;
}

@Entity("albums")
@Index("IDX_albums_public_order", ["publishedAt", "id"])
export class AlbumEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ type: "varchar", length: 180, unique: true }) slug!: string;
  @Column({ name: "model_id", type: "uuid" }) modelId!: string;
  @Column({ type: "jsonb" }) title!: LocalizedText;
  @Column({ type: "jsonb", default: () => "'{\"km\":\"\",\"en\":\"\"}'::jsonb" }) description!: LocalizedText;
  @Column({ name: "album_date", type: "date", nullable: true }) albumDate!: string | null;
  @Column({ type: "varchar", length: 20, default: "general" }) rating!: "general" | "mature";
  @Column({ type: "varchar", length: 20, default: "draft" }) status!: AlbumStatus;
  @Column({ name: "cover_file_id", type: "uuid", nullable: true }) coverFileId!: string | null;
  @Column({ name: "publish_at", type: "timestamptz", nullable: true }) publishAt!: Date | null;
  @Column({ name: "published_at", type: "timestamptz", nullable: true }) publishedAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" }) updatedAt!: Date;
  @DeleteDateColumn({ name: "deleted_at", type: "timestamptz", nullable: true }) deletedAt!: Date | null;
}

@Entity("album_categories_map")
export class AlbumCategoryMap {
  @PrimaryColumn({ name: "album_id", type: "uuid" }) albumId!: string;
  @PrimaryColumn({ name: "category_id", type: "uuid" }) categoryId!: string;
}

@Entity("album_items")
@Index("IDX_album_items_order", ["albumId", "sortOrder", "id"])
export class AlbumItem {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "album_id", type: "uuid" }) albumId!: string;
  @Column({ name: "file_id", type: "uuid" }) fileId!: string;
  @Column({ type: "varchar", length: 10 }) kind!: AlbumItemKind;
  @Column({ name: "sort_order", type: "integer", default: 0 }) sortOrder!: number;
  @Column({ type: "jsonb", default: () => "'{\"km\":\"\",\"en\":\"\"}'::jsonb" }) caption!: LocalizedText;
  @Column({ type: "integer", nullable: true }) width!: number | null;
  @Column({ type: "integer", nullable: true }) height!: number | null;
  @Column({ name: "duration_sec", type: "integer", nullable: true }) durationSec!: number | null;
  @Column({ name: "thumbnail_file_id", type: "uuid", nullable: true }) thumbnailFileId!: string | null;
  @Column({ name: "variant_320_file_id", type: "uuid", nullable: true }) variant320FileId!: string | null;
  @Column({ name: "variant_720_file_id", type: "uuid", nullable: true }) variant720FileId!: string | null;
  @Column({ name: "variant_1280_file_id", type: "uuid", nullable: true }) variant1280FileId!: string | null;
  @Column({ type: "varchar", length: 100, nullable: true }) blurhash!: string | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @DeleteDateColumn({ name: "deleted_at", type: "timestamptz", nullable: true }) deletedAt!: Date | null;
}
