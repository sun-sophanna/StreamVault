import { MigrationInterface, QueryRunner } from "typeorm";

export class MediaPublishAt1796900000008 implements MigrationInterface {
  name = "MediaPublishAt1796900000008";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE media DROP CONSTRAINT CHK_media_publish_state`);
    await queryRunner.query(`ALTER TABLE media ADD CONSTRAINT CHK_media_publish_state CHECK ((status = 'published') = is_published AND (status <> 'scheduled' OR publish_at IS NOT NULL))`);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE media SET publish_at = NULL WHERE status <> 'scheduled'`);
    await queryRunner.query(`ALTER TABLE media DROP CONSTRAINT CHK_media_publish_state`);
    await queryRunner.query(`ALTER TABLE media ADD CONSTRAINT CHK_media_publish_state CHECK ((status = 'published') = is_published AND (status = 'scheduled') = (publish_at IS NOT NULL))`);
  }
}
