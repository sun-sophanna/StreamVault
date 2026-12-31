import { MigrationInterface, QueryRunner } from "typeorm";

export class MediaImageSoftDelete1796900000009 implements MigrationInterface {
  name = "MediaImageSoftDelete1796900000009";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE media_images ADD COLUMN deleted_at timestamptz`);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE media_images DROP COLUMN deleted_at`);
  }
}
