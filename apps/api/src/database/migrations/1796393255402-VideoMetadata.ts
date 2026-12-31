import { MigrationInterface, QueryRunner } from "typeorm";

export class VideoMetadata1796393255402 implements MigrationInterface {
  name = "VideoMetadata1796393255402";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "files" ADD "poster_file_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "files" ADD "video_codec" character varying(100)`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" ADD CONSTRAINT "FK_files_poster" FOREIGN KEY ("poster_file_id") REFERENCES "files"("id") ON DELETE SET NULL`,
    );
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "files" DROP CONSTRAINT "FK_files_poster"`,
    );
    await queryRunner.query(`ALTER TABLE "files" DROP COLUMN "video_codec"`);
    await queryRunner.query(`ALTER TABLE "files" DROP COLUMN "poster_file_id"`);
  }
}
