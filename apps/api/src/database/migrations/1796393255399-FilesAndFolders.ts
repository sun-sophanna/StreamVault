import { MigrationInterface, QueryRunner } from "typeorm";

export class FilesAndFolders1796393255399 implements MigrationInterface {
  name = "FilesAndFolders1796393255399";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."file_status" AS ENUM('uploading', 'ready', 'processing', 'failed')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."upload_status" AS ENUM('receiving', 'queued', 'complete', 'failed')`,
    );
    await queryRunner.query(
      `CREATE TABLE "folders" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" character varying(255) NOT NULL, "parent_id" uuid, "owner_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_folders" PRIMARY KEY ("id"), CONSTRAINT "FK_folders_parent" FOREIGN KEY ("parent_id") REFERENCES "folders"("id") ON DELETE RESTRICT, CONSTRAINT "FK_folders_owner" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_folders_parent" ON "folders" ("parent_id")`,
    );
    await queryRunner.query(
      `CREATE TABLE "files" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" character varying(255) NOT NULL, "size" bigint NOT NULL, "mime" character varying(255) NOT NULL, "folder_id" uuid, "channel_id" uuid, "telegram_message_id" integer, "status" "public"."file_status" NOT NULL DEFAULT 'uploading', "checksum" character(64), "duration_sec" integer, "thumbnail_file_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_files" PRIMARY KEY ("id"), CONSTRAINT "FK_files_folder" FOREIGN KEY ("folder_id") REFERENCES "folders"("id") ON DELETE RESTRICT, CONSTRAINT "FK_files_channel" FOREIGN KEY ("channel_id") REFERENCES "telegram_channels"("id") ON DELETE RESTRICT, CONSTRAINT "FK_files_thumbnail" FOREIGN KEY ("thumbnail_file_id") REFERENCES "files"("id") ON DELETE SET NULL)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_files_folder" ON "files" ("folder_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_files_created" ON "files" ("created_at")`,
    );
    await queryRunner.query(
      `CREATE TABLE "upload_sessions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "owner_id" uuid NOT NULL, "name" character varying(255) NOT NULL, "size" bigint NOT NULL, "mime" character varying(255) NOT NULL, "folder_id" uuid, "received_bytes" bigint NOT NULL DEFAULT '0', "temp_path" character varying NOT NULL, "status" "public"."upload_status" NOT NULL DEFAULT 'receiving', "file_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_upload_sessions" PRIMARY KEY ("id"), CONSTRAINT "FK_uploads_owner" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT, CONSTRAINT "FK_uploads_folder" FOREIGN KEY ("folder_id") REFERENCES "folders"("id") ON DELETE RESTRICT, CONSTRAINT "FK_uploads_file" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE SET NULL)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "upload_sessions"`);
    await queryRunner.query(`DROP TABLE "files"`);
    await queryRunner.query(`DROP TABLE "folders"`);
    await queryRunner.query(`DROP TYPE "public"."upload_status"`);
    await queryRunner.query(`DROP TYPE "public"."file_status"`);
  }
}
