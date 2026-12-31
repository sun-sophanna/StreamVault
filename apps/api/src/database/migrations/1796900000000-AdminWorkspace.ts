import { MigrationInterface, QueryRunner } from "typeorm";

export class AdminWorkspace1796900000000 implements MigrationInterface {
  name = "AdminWorkspace1796900000000";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE users ADD COLUMN disabled_at timestamptz, ADD COLUMN deleted_at timestamptz`,
    );
    await queryRunner.query(
      `ALTER TABLE files ADD COLUMN deleted_at timestamptz`,
    );
    await queryRunner.query(
      `ALTER TABLE media ADD COLUMN deleted_at timestamptz`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_files_deleted" ON files (deleted_at) WHERE deleted_at IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_media_deleted" ON media (deleted_at) WHERE deleted_at IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE play_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, media_id uuid NOT NULL REFERENCES media(id) ON DELETE CASCADE, episode_id uuid REFERENCES episodes(id) ON DELETE SET NULL, started_at timestamptz NOT NULL DEFAULT now())`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_play_events_started" ON play_events (started_at)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_play_events_media_started" ON play_events (media_id, started_at)`,
    );
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE play_events`);
    await queryRunner.query(`DROP INDEX "IDX_media_deleted"`);
    await queryRunner.query(`DROP INDEX "IDX_files_deleted"`);
    await queryRunner.query(`ALTER TABLE media DROP COLUMN deleted_at`);
    await queryRunner.query(`ALTER TABLE files DROP COLUMN deleted_at`);
    await queryRunner.query(
      `ALTER TABLE users DROP COLUMN deleted_at, DROP COLUMN disabled_at`,
    );
  }
}
