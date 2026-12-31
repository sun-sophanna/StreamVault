import { MigrationInterface, QueryRunner } from "typeorm";

export class AlbumUploadDestination1796900000015 implements MigrationInterface {
  name = "AlbumUploadDestination1796900000015";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE upload_sessions
      ADD COLUMN album_id uuid REFERENCES albums(id) ON DELETE SET NULL,
      ADD COLUMN destination_chat_id varchar(80),
      ADD COLUMN topic_id integer,
      ADD COLUMN duplicate_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      ADD COLUMN keep_original boolean NOT NULL DEFAULT true`);
    await queryRunner.query(`CREATE INDEX IDX_upload_sessions_album ON upload_sessions (album_id, created_at DESC) WHERE album_id IS NOT NULL`);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IDX_upload_sessions_album`);
    await queryRunner.query(`ALTER TABLE upload_sessions DROP COLUMN keep_original, DROP COLUMN duplicate_file_id, DROP COLUMN topic_id, DROP COLUMN destination_chat_id, DROP COLUMN album_id`);
  }
}
