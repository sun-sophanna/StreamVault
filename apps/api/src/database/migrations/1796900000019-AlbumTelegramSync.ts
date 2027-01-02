import { MigrationInterface, QueryRunner } from "typeorm";

export class AlbumTelegramSync1796900000019 implements MigrationInterface {
  name = "AlbumTelegramSync1796900000019";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "album_models"
      ADD "content_rating" varchar(20) NOT NULL DEFAULT 'general',
      ADD "telegram_chat_id" varchar(80),
      ADD "telegram_access_hash" varchar(80),
      ADD "telegram_sync_enabled" boolean NOT NULL DEFAULT false,
      ADD "telegram_sync_status" varchar(20) NOT NULL DEFAULT 'off',
      ADD "telegram_sync_error" varchar(500),
      ADD "telegram_card_message_id" integer,
      ADD "telegram_card_file_id" uuid,
      ADD "telegram_synced_at" timestamptz`);
    await queryRunner.query(`ALTER TABLE "albums"
      ADD "rights_confirmed" boolean NOT NULL DEFAULT false,
      ADD "telegram_topic_id" integer,
      ADD "telegram_card_message_id" integer,
      ADD "telegram_card_file_id" uuid,
      ADD "telegram_sync_enabled" boolean NOT NULL DEFAULT false,
      ADD "telegram_sync_status" varchar(20) NOT NULL DEFAULT 'off',
      ADD "telegram_sync_error" varchar(500),
      ADD "telegram_synced_at" timestamptz,
      ADD "telegram_last_pull_at" timestamptz`);
    await queryRunner.query(`ALTER TABLE "album_items"
      ADD "content_rating" varchar(20) NOT NULL DEFAULT 'general',
      ADD "telegram_topic_id" integer,
      ADD "telegram_chat_id" varchar(80),
      ADD "telegram_message_id" integer,
      ADD "telegram_unique_id" varchar(160),
      ADD "telegram_soft_removed" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`CREATE INDEX "IDX_album_models_telegram_chat" ON "album_models" ("telegram_chat_id") WHERE "telegram_chat_id" IS NOT NULL`);
    await queryRunner.query(`CREATE INDEX "IDX_album_items_telegram_message" ON "album_items" ("album_id", "telegram_chat_id", "telegram_message_id") WHERE "telegram_message_id" IS NOT NULL`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_album_items_telegram_message"`);
    await queryRunner.query(`DROP INDEX "IDX_album_models_telegram_chat"`);
    await queryRunner.query(`ALTER TABLE "album_items" DROP COLUMN "telegram_soft_removed", DROP COLUMN "telegram_unique_id", DROP COLUMN "telegram_message_id", DROP COLUMN "telegram_chat_id", DROP COLUMN "telegram_topic_id", DROP COLUMN "content_rating"`);
    await queryRunner.query(`ALTER TABLE "albums" DROP COLUMN "telegram_last_pull_at", DROP COLUMN "telegram_synced_at", DROP COLUMN "telegram_sync_error", DROP COLUMN "telegram_sync_status", DROP COLUMN "telegram_sync_enabled", DROP COLUMN "telegram_card_file_id", DROP COLUMN "telegram_card_message_id", DROP COLUMN "telegram_topic_id", DROP COLUMN "rights_confirmed"`);
    await queryRunner.query(`ALTER TABLE "album_models" DROP COLUMN "telegram_synced_at", DROP COLUMN "telegram_card_file_id", DROP COLUMN "telegram_card_message_id", DROP COLUMN "telegram_sync_error", DROP COLUMN "telegram_sync_status", DROP COLUMN "telegram_sync_enabled", DROP COLUMN "telegram_access_hash", DROP COLUMN "telegram_chat_id", DROP COLUMN "content_rating"`);
  }
}
