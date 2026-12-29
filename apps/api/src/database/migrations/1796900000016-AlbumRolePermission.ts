import { MigrationInterface, QueryRunner } from "typeorm";

export class AlbumRolePermission1796900000016 implements MigrationInterface {
  name = "AlbumRolePermission1796900000016";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE roles SET permissions = array_append(permissions, 'albums.manage')
      WHERE is_system = true AND name IN ('admin', 'editor') AND NOT ('albums.manage' = ANY(permissions))`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE roles SET permissions = array_remove(permissions, 'albums.manage')
      WHERE is_system = true AND name IN ('admin', 'editor')`);
  }
}
