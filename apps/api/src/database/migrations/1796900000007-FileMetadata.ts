import { MigrationInterface, QueryRunner } from "typeorm";

export class FileMetadata1796900000007 implements MigrationInterface {
  name = "FileMetadata1796900000007";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE files ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}'::jsonb`);
    await queryRunner.query(`UPDATE files SET metadata = jsonb_strip_nulls(jsonb_build_object('durationSec', duration_sec, 'width', width, 'height', height, 'videoCodec', video_codec, 'size', size::numeric, 'fileName', name, 'caption', caption)) WHERE mime LIKE 'video/%'`);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE files DROP COLUMN metadata`);
  }
}
