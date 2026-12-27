import { MigrationInterface, QueryRunner } from "typeorm";

export class CatalogTimeline1796900000013 implements MigrationInterface {
  name = "CatalogTimeline1796900000013";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE media ADD COLUMN published_at timestamptz`);
    await queryRunner.query(`UPDATE media SET published_at = COALESCE(publish_at, created_at) WHERE is_published = true`);
    await queryRunner.query(`CREATE INDEX IDX_media_published_at_id ON media (published_at DESC, id DESC) WHERE is_published = true AND deleted_at IS NULL`);
    await queryRunner.query(`ALTER TYPE media_image_kind ADD VALUE IF NOT EXISTS 'video'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS IDX_media_published_at_id`);
    await queryRunner.query(`ALTER TABLE media DROP COLUMN published_at`);
    // PostgreSQL cannot remove an enum value without rebuilding the type.
  }
}
