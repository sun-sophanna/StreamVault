import { MigrationInterface, QueryRunner } from "typeorm";

export class HlsStatus1796393255404 implements MigrationInterface {
  name = "HlsStatus1796393255404";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."hls_status" AS ENUM ('none', 'queued', 'processing', 'ready', 'failed')`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" ADD "hls_status" "public"."hls_status" NOT NULL DEFAULT 'none'`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "files" DROP COLUMN "hls_status"`);
    await queryRunner.query(`DROP TYPE "public"."hls_status"`);
  }
}
