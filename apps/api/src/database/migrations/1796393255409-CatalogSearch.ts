import { MigrationInterface, QueryRunner } from "typeorm";

export class CatalogSearch1796393255409 implements MigrationInterface {
  name = "CatalogSearch1796393255409";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public`,
    );
    await queryRunner.query(
      `CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public`,
    );
    await queryRunner.query(`
      CREATE FUNCTION public.search_normalize(value text) RETURNS text
      LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $function$
        SELECT lower(public.unaccent('public.unaccent'::regdictionary, coalesce(value, '')))
      $function$
    `);
    for (const [name, table, column] of [
      ["IDX_search_media_title_trgm", "media_translations", "title"],
      ["IDX_search_media_original_trgm", "media", "original_title"],
      ["IDX_search_media_slug_trgm", "media", "slug"],
      ["IDX_search_person_name_trgm", "person_translations", "name"],
      ["IDX_search_tag_name_trgm", "tag_translations", "name"],
    ])
      await queryRunner.query(
        `CREATE INDEX "${name}" ON "${table}" USING gin (public.search_normalize("${column}") gin_trgm_ops)`,
      );
    await queryRunner.query(
      `CREATE INDEX "IDX_search_media_filters" ON media (type, country, year, rating, created_at DESC) WHERE status = 'published' AND is_published = true`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_search_media_release" ON media (release_date DESC) WHERE status = 'published' AND is_published = true`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_search_media_quality" ON media USING gin (quality_badges)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_search_media_audio" ON media USING gin (audio_languages)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_search_media_subtitles" ON media USING gin (subtitle_languages)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_search_media_people_person" ON media_people (person_id, media_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_search_watch_media" ON watch_progress (media_id)`,
    );
    await queryRunner.query(`
      CREATE TABLE catalog_search_history (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid REFERENCES users(id) ON DELETE CASCADE,
        query varchar(150) NOT NULL,
        normalized_query varchar(150) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_catalog_search_history_user_created" ON catalog_search_history (user_id, created_at)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_catalog_search_history_term_created" ON catalog_search_history (normalized_query, created_at)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE catalog_search_history`);
    for (const name of [
      "IDX_search_watch_media",
      "IDX_search_media_people_person",
      "IDX_search_media_subtitles",
      "IDX_search_media_audio",
      "IDX_search_media_quality",
      "IDX_search_media_release",
      "IDX_search_media_filters",
      "IDX_search_tag_name_trgm",
      "IDX_search_person_name_trgm",
      "IDX_search_media_slug_trgm",
      "IDX_search_media_original_trgm",
      "IDX_search_media_title_trgm",
    ])
      await queryRunner.query(`DROP INDEX "${name}"`);
    await queryRunner.query(`DROP FUNCTION public.search_normalize(text)`);
  }
}
