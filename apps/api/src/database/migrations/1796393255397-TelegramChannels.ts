import { MigrationInterface, QueryRunner } from "typeorm";

export class TelegramChannels1796393255397 implements MigrationInterface {
  name = "TelegramChannels1796393255397";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "telegram_channels" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "telegram_channel_id" bigint NOT NULL, "access_hash" bigint NOT NULL, "title" character varying(255) NOT NULL, "used_bytes" bigint NOT NULL DEFAULT '0', "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_telegram_channels_telegram_channel_id" UNIQUE ("telegram_channel_id"), CONSTRAINT "PK_telegram_channels" PRIMARY KEY ("id"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "telegram_channels"`);
  }
}
