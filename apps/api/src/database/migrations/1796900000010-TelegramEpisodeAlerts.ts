import { MigrationInterface, QueryRunner } from "typeorm";

export class TelegramEpisodeAlerts1796900000010 implements MigrationInterface {
  name = "TelegramEpisodeAlerts1796900000010";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users ADD COLUMN telegram_episode_alerts_at timestamptz`);
    await queryRunner.query(`ALTER TABLE episodes ADD COLUMN created_at timestamptz NOT NULL DEFAULT now()`);
    await queryRunner.query(`CREATE TABLE telegram_episode_notifications (
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      episode_id uuid NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
      sent_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, episode_id)
    )`);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE telegram_episode_notifications`);
    await queryRunner.query(`ALTER TABLE episodes DROP COLUMN created_at`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN telegram_episode_alerts_at`);
  }
}
