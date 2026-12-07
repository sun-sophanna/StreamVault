import { MigrationInterface, QueryRunner } from "typeorm";

export class MediaCatalog1796393255403 implements MigrationInterface {
  name = "MediaCatalog1796393255403";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."media_type" AS ENUM ('movie', 'series')`,
    );
    await queryRunner.query(
      `CREATE TABLE "genres" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "slug" character varying(120) NOT NULL, CONSTRAINT "PK_genres" PRIMARY KEY ("id"), CONSTRAINT "UQ_genres_slug" UNIQUE ("slug"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "media" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "type" "public"."media_type" NOT NULL, "slug" character varying(200) NOT NULL, "year" integer, "rating" numeric(3,1), "poster_file_id" uuid, "backdrop_file_id" uuid, "file_id" uuid, "is_published" boolean NOT NULL DEFAULT false, "created_at" timestamptz NOT NULL DEFAULT now(), CONSTRAINT "PK_media" PRIMARY KEY ("id"), CONSTRAINT "UQ_media_slug" UNIQUE ("slug"), CONSTRAINT "FK_media_poster" FOREIGN KEY ("poster_file_id") REFERENCES "files"("id") ON DELETE SET NULL, CONSTRAINT "FK_media_backdrop" FOREIGN KEY ("backdrop_file_id") REFERENCES "files"("id") ON DELETE SET NULL, CONSTRAINT "FK_media_file" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE SET NULL, CONSTRAINT "CHK_media_rating" CHECK ("rating" IS NULL OR ("rating" >= 0 AND "rating" <= 10)))`,
    );
    await queryRunner.query(
      `CREATE TABLE "media_genres" ("media_id" uuid NOT NULL, "genre_id" uuid NOT NULL, CONSTRAINT "PK_media_genres" PRIMARY KEY ("media_id", "genre_id"), CONSTRAINT "FK_media_genres_media" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE CASCADE, CONSTRAINT "FK_media_genres_genre" FOREIGN KEY ("genre_id") REFERENCES "genres"("id") ON DELETE CASCADE)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_genres_genre" ON "media_genres" ("genre_id")`,
    );
    await queryRunner.query(
      `CREATE TABLE "media_translations" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "media_id" uuid NOT NULL, "locale" "public"."user_locale" NOT NULL, "title" character varying(255) NOT NULL, "description" text NOT NULL, CONSTRAINT "PK_media_translations" PRIMARY KEY ("id"), CONSTRAINT "UQ_media_translation_locale" UNIQUE ("media_id", "locale"), CONSTRAINT "FK_media_translation_media" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE CASCADE)`,
    );
    await queryRunner.query(
      `CREATE TABLE "genre_translations" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "genre_id" uuid NOT NULL, "locale" "public"."user_locale" NOT NULL, "name" character varying(120) NOT NULL, CONSTRAINT "PK_genre_translations" PRIMARY KEY ("id"), CONSTRAINT "UQ_genre_translation_locale" UNIQUE ("genre_id", "locale"), CONSTRAINT "FK_genre_translation_genre" FOREIGN KEY ("genre_id") REFERENCES "genres"("id") ON DELETE CASCADE)`,
    );
    await queryRunner.query(
      `CREATE TABLE "seasons" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "media_id" uuid NOT NULL, "number" integer NOT NULL, CONSTRAINT "PK_seasons" PRIMARY KEY ("id"), CONSTRAINT "UQ_season_media_number" UNIQUE ("media_id", "number"), CONSTRAINT "FK_season_media" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE CASCADE, CONSTRAINT "CHK_season_number" CHECK ("number" > 0))`,
    );
    await queryRunner.query(
      `CREATE TABLE "episodes" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "season_id" uuid NOT NULL, "number" integer NOT NULL, "file_id" uuid NOT NULL, "duration_sec" integer, CONSTRAINT "PK_episodes" PRIMARY KEY ("id"), CONSTRAINT "UQ_episode_season_number" UNIQUE ("season_id", "number"), CONSTRAINT "FK_episode_season" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE CASCADE, CONSTRAINT "FK_episode_file" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT, CONSTRAINT "CHK_episode_number" CHECK ("number" > 0), CONSTRAINT "CHK_episode_duration" CHECK ("duration_sec" IS NULL OR "duration_sec" >= 0))`,
    );
    await queryRunner.query(
      `CREATE TABLE "episode_translations" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "episode_id" uuid NOT NULL, "locale" "public"."user_locale" NOT NULL, "title" character varying(255) NOT NULL, "description" text NOT NULL, CONSTRAINT "PK_episode_translations" PRIMARY KEY ("id"), CONSTRAINT "UQ_episode_translation_locale" UNIQUE ("episode_id", "locale"), CONSTRAINT "FK_episode_translation_episode" FOREIGN KEY ("episode_id") REFERENCES "episodes"("id") ON DELETE CASCADE)`,
    );
    await queryRunner.query(
      `CREATE TABLE "subtitles" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "media_id" uuid, "episode_id" uuid, "file_id" uuid NOT NULL, "locale" "public"."user_locale" NOT NULL, "label" character varying(120) NOT NULL, CONSTRAINT "PK_subtitles" PRIMARY KEY ("id"), CONSTRAINT "FK_subtitle_media" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE CASCADE, CONSTRAINT "FK_subtitle_episode" FOREIGN KEY ("episode_id") REFERENCES "episodes"("id") ON DELETE CASCADE, CONSTRAINT "FK_subtitle_file" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT, CONSTRAINT "CHK_subtitle_owner" CHECK (("media_id" IS NULL) <> ("episode_id" IS NULL)))`,
    );
    await queryRunner.query(
      `CREATE TABLE "favorites" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "media_id" uuid NOT NULL, CONSTRAINT "PK_favorites" PRIMARY KEY ("id"), CONSTRAINT "UQ_favorite_user_media" UNIQUE ("user_id", "media_id"), CONSTRAINT "FK_favorite_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE, CONSTRAINT "FK_favorite_media" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE CASCADE)`,
    );
    await queryRunner.query(
      `CREATE TABLE "watch_progress" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "media_id" uuid NOT NULL, "episode_id" uuid, "position_sec" integer NOT NULL, "updated_at" timestamptz NOT NULL DEFAULT now(), CONSTRAINT "PK_watch_progress" PRIMARY KEY ("id"), CONSTRAINT "FK_watch_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE, CONSTRAINT "FK_watch_media" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE CASCADE, CONSTRAINT "FK_watch_episode" FOREIGN KEY ("episode_id") REFERENCES "episodes"("id") ON DELETE CASCADE, CONSTRAINT "CHK_watch_position" CHECK ("position_sec" >= 0))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_watch_progress_movie" ON "watch_progress" ("user_id", "media_id") WHERE "episode_id" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_watch_progress_episode" ON "watch_progress" ("user_id", "media_id", "episode_id") WHERE "episode_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_watch_progress_updated" ON "watch_progress" ("user_id", "updated_at" DESC)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [
      "watch_progress",
      "favorites",
      "subtitles",
      "episode_translations",
      "episodes",
      "seasons",
      "genre_translations",
      "media_translations",
      "media_genres",
      "media",
      "genres",
    ])
      await queryRunner.query(`DROP TABLE "${table}"`);
    await queryRunner.query(`DROP TYPE "public"."media_type"`);
  }
}
