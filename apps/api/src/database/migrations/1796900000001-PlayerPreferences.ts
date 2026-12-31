import { MigrationInterface, QueryRunner } from "typeorm";

export class PlayerPreferences1796900000001 implements MigrationInterface {
  name = "PlayerPreferences1796900000001";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users ADD COLUMN player_preferences jsonb NOT NULL DEFAULT '{}'::jsonb`);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users DROP COLUMN player_preferences`);
  }
}
