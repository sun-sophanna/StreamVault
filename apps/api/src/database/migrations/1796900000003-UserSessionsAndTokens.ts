import { MigrationInterface, QueryRunner } from "typeorm";

export class UserSessionsAndTokens1796900000003 implements MigrationInterface {
  name = "UserSessionsAndTokens1796900000003";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE auth_sessions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      refresh_token_hash varchar,
      ip inet,
      user_agent varchar(500),
      last_used_at timestamptz,
      revoked_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await queryRunner.query(`CREATE INDEX "IDX_auth_sessions_user" ON auth_sessions (user_id, created_at)`);
    await queryRunner.query(`CREATE TABLE user_action_tokens (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind varchar(10) NOT NULL CHECK (kind IN ('invite', 'reset')),
      token_hash varchar(64) NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      consumed_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await queryRunner.query(`CREATE INDEX "IDX_user_action_tokens_user_kind" ON user_action_tokens (user_id, kind)`);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE user_action_tokens`);
    await queryRunner.query(`DROP TABLE auth_sessions`);
  }
}
