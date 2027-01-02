import { MigrationInterface, QueryRunner } from "typeorm";

export class AlbumModelTelegramOrganization1796900000020 implements MigrationInterface {
  name = "AlbumModelTelegramOrganization1796900000020";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "album_models"
      ADD "telegram_cover_message_id" integer,
      ADD "telegram_cover_file_id" uuid,
      ADD "telegram_folder_id" integer,
      ADD "telegram_applied_folder_id" integer,
      ADD "telegram_archive" boolean NOT NULL DEFAULT false`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "album_models"
      DROP COLUMN "telegram_archive",
      DROP COLUMN "telegram_applied_folder_id",
      DROP COLUMN "telegram_folder_id",
      DROP COLUMN "telegram_cover_file_id",
      DROP COLUMN "telegram_cover_message_id"`);
  }
}
