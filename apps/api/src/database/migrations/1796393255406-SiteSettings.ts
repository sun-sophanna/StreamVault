import { MigrationInterface, QueryRunner } from "typeorm";

export class SiteSettings1796393255406 implements MigrationInterface {
  name = "SiteSettings1796393255406";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "site_settings" ("id" integer NOT NULL, "version" integer NOT NULL DEFAULT 1, "groups" jsonb NOT NULL, "updated_at" timestamptz NOT NULL DEFAULT now(), CONSTRAINT "PK_site_settings" PRIMARY KEY ("id"))`,
    );
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "site_settings"`);
  }
}
