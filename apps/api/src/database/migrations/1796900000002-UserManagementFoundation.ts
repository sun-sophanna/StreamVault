import { MigrationInterface, QueryRunner } from "typeorm";
import { SYSTEM_ROLE_PERMISSIONS } from "@streamvault/shared";

export class UserManagementFoundation1796900000002 implements MigrationInterface {
  name = "UserManagementFoundation1796900000002";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE user_status AS ENUM ('active', 'suspended', 'banned')`);
    await queryRunner.query(`CREATE TYPE user_created_via AS ENUM ('email', 'telegram', 'admin', 'invite')`);
    await queryRunner.query(`CREATE TABLE roles (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name varchar(80) NOT NULL UNIQUE,
      description varchar(500) NOT NULL DEFAULT '',
      is_system boolean NOT NULL DEFAULT false,
      permissions text[] NOT NULL DEFAULT '{}'
    )`);
    for (const name of ["admin", "editor", "viewer"] as const) {
      await queryRunner.query(
        `INSERT INTO roles (name, is_system, permissions) VALUES ($1, true, $2)`,
        [name, SYSTEM_ROLE_PERMISSIONS[name]],
      );
    }
    await queryRunner.query(`ALTER TABLE users
      ADD COLUMN display_name varchar(160),
      ADD COLUMN avatar_file_id uuid,
      ADD COLUMN phone varchar(40),
      ADD COLUMN role_id uuid REFERENCES roles(id),
      ADD COLUMN status user_status NOT NULL DEFAULT 'active',
      ADD COLUMN status_reason varchar(500),
      ADD COLUMN status_until timestamptz,
      ADD COLUMN last_login_at timestamptz,
      ADD COLUMN last_login_ip inet,
      ADD COLUMN email_verified_at timestamptz,
      ADD COLUMN telegram_user_id bigint UNIQUE,
      ADD COLUMN created_via user_created_via NOT NULL DEFAULT 'email',
      ADD COLUMN must_change_password boolean NOT NULL DEFAULT false,
      ADD COLUMN auth_token_version integer NOT NULL DEFAULT 0`);
    await queryRunner.query(`UPDATE users SET role_id = roles.id FROM roles WHERE roles.name = users.role::text`);
    await queryRunner.query(`UPDATE users SET status = 'suspended' WHERE disabled_at IS NOT NULL`);
    await queryRunner.query(`CREATE INDEX "IDX_users_role_status" ON users (role_id, status) WHERE deleted_at IS NULL`);
    await queryRunner.query(`CREATE INDEX "IDX_users_last_login" ON users (last_login_at)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_users_last_login"`);
    await queryRunner.query(`DROP INDEX "IDX_users_role_status"`);
    await queryRunner.query(`ALTER TABLE users
      DROP COLUMN auth_token_version,
      DROP COLUMN must_change_password,
      DROP COLUMN created_via,
      DROP COLUMN telegram_user_id,
      DROP COLUMN email_verified_at,
      DROP COLUMN last_login_ip,
      DROP COLUMN last_login_at,
      DROP COLUMN status_until,
      DROP COLUMN status_reason,
      DROP COLUMN status,
      DROP COLUMN role_id,
      DROP COLUMN phone,
      DROP COLUMN avatar_file_id,
      DROP COLUMN display_name`);
    await queryRunner.query(`DROP TABLE roles`);
    await queryRunner.query(`DROP TYPE user_created_via`);
    await queryRunner.query(`DROP TYPE user_status`);
  }
}
