import { MigrationInterface, QueryRunner } from "typeorm";

export class ActiveTelegramFileDedup1796900000018 implements MigrationInterface {
  name = "ActiveTelegramFileDedup1796900000018";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_files_channel_unique"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_files_channel_unique" ON "files" ("channel_id", "telegram_unique_id") WHERE "deleted_at" IS NULL`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_files_channel_unique"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_files_channel_unique" ON "files" ("channel_id", "telegram_unique_id")`,
    );
  }
}
