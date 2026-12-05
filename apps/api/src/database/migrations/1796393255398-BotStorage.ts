import { MigrationInterface, QueryRunner } from "typeorm";

export class BotStorage1796393255398 implements MigrationInterface {
  name = "BotStorage1796393255398";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "telegram_channels" ALTER COLUMN "access_hash" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "telegram_file_chunks" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "channel_id" uuid NOT NULL, "root_message_id" integer NOT NULL, "part_index" integer NOT NULL, "message_id" integer NOT NULL, "file_id" character varying NOT NULL, "start_byte" bigint NOT NULL, "size_bytes" integer NOT NULL, CONSTRAINT "PK_telegram_file_chunks" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_telegram_file_chunks_root_part" ON "telegram_file_chunks" ("channel_id", "root_message_id", "part_index")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_telegram_file_chunks_root_part"`);
    await queryRunner.query(`DROP TABLE "telegram_file_chunks"`);
    await queryRunner.query(
      `ALTER TABLE "telegram_channels" ALTER COLUMN "access_hash" SET NOT NULL`,
    );
  }
}
