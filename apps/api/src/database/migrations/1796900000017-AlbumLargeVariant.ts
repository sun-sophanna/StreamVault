import { MigrationInterface, QueryRunner } from "typeorm";

export class AlbumLargeVariant1796900000017 implements MigrationInterface {
  name = "AlbumLargeVariant1796900000017";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE album_items ADD COLUMN variant_1280_file_id uuid`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE album_items DROP COLUMN variant_1280_file_id`,
    );
  }
}
