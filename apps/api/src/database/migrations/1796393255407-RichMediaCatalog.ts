import { MigrationInterface, QueryRunner } from "typeorm";

export class RichMediaCatalog1796393255407 implements MigrationInterface {
  name = "RichMediaCatalog1796393255407";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "media_status" AS ENUM ('draft','scheduled','published','archived')`,
    );
    await queryRunner.query(
      `CREATE TYPE "media_age_rating" AS ENUM ('G','PG','PG-13','R','18+')`,
    );
    await queryRunner.query(
      `CREATE TYPE "media_quality_badge" AS ENUM ('SD','HD','FHD','4K')`,
    );
    await queryRunner.query(
      `CREATE TYPE "media_person_role" AS ENUM ('actor','director','writer')`,
    );
    await queryRunner.query(
      `CREATE TYPE "media_image_kind" AS ENUM ('poster','backdrop','logo','screenshot')`,
    );
    await queryRunner.query(
      `ALTER TABLE "genres" ADD "parent_id" uuid, ADD "sort_order" integer NOT NULL DEFAULT 0, ADD "icon" varchar(80)`,
    );
    await queryRunner.query(
      `ALTER TABLE "genres" ADD CONSTRAINT "FK_genres_parent" FOREIGN KEY ("parent_id") REFERENCES "genres"("id") ON DELETE RESTRICT`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_genres_parent_sort" ON "genres"("parent_id","sort_order")`,
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD "original_title" varchar(255), ADD "release_date" date, ADD "runtime_minutes" integer, ADD "country" varchar(2), ADD "original_language" varchar(16), ADD "audio_languages" text[] NOT NULL DEFAULT '{}', ADD "subtitle_languages" text[] NOT NULL DEFAULT '{}', ADD "age_rating" media_age_rating, ADD "quality_badges" media_quality_badge[] NOT NULL DEFAULT '{}', ADD "studio" varchar(180), ADD "network" varchar(180), ADD "status" media_status NOT NULL DEFAULT 'draft', ADD "publish_at" timestamptz, ADD "is_featured" boolean NOT NULL DEFAULT false, ADD "trailer_url" text, ADD "trailer_file_id" uuid, ADD "imdb_id" varchar(16), ADD "tmdb_id" varchar(24), ADD "license_note" text, ADD "license_expires_at" timestamptz`,
    );
    await queryRunner.query(
      `UPDATE "media" SET "status" = 'published' WHERE "is_published" = true`,
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD CONSTRAINT "FK_media_trailer_file" FOREIGN KEY ("trailer_file_id") REFERENCES "files"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD CONSTRAINT "CHK_media_runtime" CHECK ("runtime_minutes" IS NULL OR "runtime_minutes" > 0)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_scheduled" ON "media"("publish_at") WHERE "status" = 'scheduled'`,
    );
    await queryRunner.query(
      `CREATE TABLE "tags" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "slug" varchar(120) NOT NULL UNIQUE)`,
    );
    await queryRunner.query(
      `CREATE TABLE "tag_translations" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "tag_id" uuid NOT NULL REFERENCES "tags"("id") ON DELETE CASCADE, "locale" user_locale NOT NULL, "name" varchar(120) NOT NULL, CONSTRAINT "UQ_tag_translation_locale" UNIQUE ("tag_id","locale"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "media_tags" ("media_id" uuid NOT NULL REFERENCES "media"("id") ON DELETE CASCADE, "tag_id" uuid NOT NULL REFERENCES "tags"("id") ON DELETE CASCADE, PRIMARY KEY ("media_id","tag_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_tags_tag" ON "media_tags"("tag_id")`,
    );
    await queryRunner.query(
      `CREATE TABLE "people" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "photo_file_id" uuid REFERENCES "files"("id") ON DELETE SET NULL)`,
    );
    await queryRunner.query(
      `CREATE TABLE "person_translations" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "person_id" uuid NOT NULL REFERENCES "people"("id") ON DELETE CASCADE, "locale" user_locale NOT NULL, "name" varchar(180) NOT NULL, CONSTRAINT "UQ_person_translation_locale" UNIQUE ("person_id","locale"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "media_people" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "media_id" uuid NOT NULL REFERENCES "media"("id") ON DELETE CASCADE, "person_id" uuid NOT NULL REFERENCES "people"("id") ON DELETE RESTRICT, "role" media_person_role NOT NULL, "character_name" varchar(180) NOT NULL DEFAULT '', "sort_order" integer NOT NULL DEFAULT 0, CONSTRAINT "UQ_media_person_role" UNIQUE ("media_id","person_id","role","character_name"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_people_order" ON "media_people"("media_id","sort_order")`,
    );
    await queryRunner.query(
      `CREATE TABLE "media_images" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "media_id" uuid REFERENCES "media"("id") ON DELETE CASCADE, "episode_id" uuid REFERENCES "episodes"("id") ON DELETE CASCADE, "file_id" uuid NOT NULL REFERENCES "files"("id") ON DELETE RESTRICT, "kind" media_image_kind NOT NULL, "sort_order" integer NOT NULL DEFAULT 0, CONSTRAINT "CHK_media_image_owner" CHECK (("media_id" IS NULL) <> ("episode_id" IS NULL)))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_images_media_order" ON "media_images"("media_id","sort_order")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_images_episode_order" ON "media_images"("episode_id","sort_order")`,
    );
    await queryRunner.query(
      `CREATE TABLE "media_image_translations" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "image_id" uuid NOT NULL REFERENCES "media_images"("id") ON DELETE CASCADE, "locale" user_locale NOT NULL, "caption" varchar(255) NOT NULL, CONSTRAINT "UQ_media_image_translation_locale" UNIQUE ("image_id","locale"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "collections" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "slug" varchar(120) NOT NULL UNIQUE, "is_public" boolean NOT NULL DEFAULT false, "sort_order" integer NOT NULL DEFAULT 0)`,
    );
    await queryRunner.query(
      `CREATE TABLE "collection_translations" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "collection_id" uuid NOT NULL REFERENCES "collections"("id") ON DELETE CASCADE, "locale" user_locale NOT NULL, "title" varchar(180) NOT NULL, "description" text NOT NULL, CONSTRAINT "UQ_collection_translation_locale" UNIQUE ("collection_id","locale"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "collection_media" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid(), "collection_id" uuid NOT NULL REFERENCES "collections"("id") ON DELETE CASCADE, "media_id" uuid NOT NULL REFERENCES "media"("id") ON DELETE CASCADE, "sort_order" integer NOT NULL, CONSTRAINT "UQ_collection_media" UNIQUE ("collection_id","media_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_collection_media_order" ON "collection_media"("collection_id","sort_order")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      "collection_media",
      "collection_translations",
      "collections",
      "media_image_translations",
      "media_images",
      "media_people",
      "person_translations",
      "people",
      "media_tags",
      "tag_translations",
      "tags",
    ])
      await queryRunner.query(`DROP TABLE "${table}"`);
    await queryRunner.query(
      `ALTER TABLE "media" DROP CONSTRAINT "FK_media_trailer_file", DROP CONSTRAINT "CHK_media_runtime"`,
    );
    await queryRunner.query(`DROP INDEX "IDX_media_scheduled"`);
    for (const column of [
      "original_title",
      "release_date",
      "runtime_minutes",
      "country",
      "original_language",
      "audio_languages",
      "subtitle_languages",
      "age_rating",
      "quality_badges",
      "studio",
      "network",
      "status",
      "publish_at",
      "is_featured",
      "trailer_url",
      "trailer_file_id",
      "imdb_id",
      "tmdb_id",
      "license_note",
      "license_expires_at",
    ])
      await queryRunner.query(`ALTER TABLE "media" DROP COLUMN "${column}"`);
    await queryRunner.query(`DROP INDEX "IDX_genres_parent_sort"`);
    await queryRunner.query(
      `ALTER TABLE "genres" DROP CONSTRAINT "FK_genres_parent", DROP COLUMN "parent_id", DROP COLUMN "sort_order", DROP COLUMN "icon"`,
    );
    for (const type of [
      "media_image_kind",
      "media_person_role",
      "media_quality_badge",
      "media_age_rating",
      "media_status",
    ])
      await queryRunner.query(`DROP TYPE "${type}"`);
  }
}
