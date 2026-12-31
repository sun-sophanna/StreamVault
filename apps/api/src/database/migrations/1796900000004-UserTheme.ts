import { MigrationInterface, QueryRunner } from "typeorm";

export class UserTheme1796900000004 implements MigrationInterface {
  name = "UserTheme1796900000004";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users ADD COLUMN theme varchar(10) NOT NULL DEFAULT 'system' CHECK (theme IN ('system', 'light', 'dark'))`);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users DROP COLUMN theme`);
  }
}
