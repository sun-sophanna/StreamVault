import { MigrationInterface, QueryRunner } from "typeorm";

export class TelegramImports1796393255400 implements MigrationInterface {
  name = "TelegramImports1796393255400";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."telegram_channel_kind" AS ENUM('storage', 'source')`,
    );
    await queryRunner.query(
      `ALTER TABLE "telegram_channels" ADD "kind" "public"."telegram_channel_kind" NOT NULL DEFAULT 'storage'`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."file_source" AS ENUM('upload', 'forward', 'import')`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" ADD "source" "public"."file_source" NOT NULL DEFAULT 'upload'`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" ADD "original_chat_id" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" ADD "original_message_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" ADD "telegram_unique_id" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" ADD "telegram_file_id" character varying`,
    );
    await queryRunner.query(`ALTER TABLE "files" ADD "caption" text`);
    await queryRunner.query(`ALTER TABLE "files" ADD "width" integer`);
    await queryRunner.query(`ALTER TABLE "files" ADD "height" integer`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_files_channel_unique" ON "files" ("channel_id", "telegram_unique_id")`,
    );
    await queryRunner.query(
      `CREATE TABLE "telegram_links" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "telegram_user_id" bigint NOT NULL, "linked_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_telegram_links_user" UNIQUE ("user_id"), CONSTRAINT "UQ_telegram_links_telegram_user" UNIQUE ("telegram_user_id"), CONSTRAINT "PK_telegram_links" PRIMARY KEY ("id"), CONSTRAINT "FK_telegram_links_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE)`,
    );
    await queryRunner.query(
      `CREATE TABLE "telegram_link_codes" ("code" character varying(16) NOT NULL, "user_id" uuid NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "UQ_telegram_link_codes_user" UNIQUE ("user_id"), CONSTRAINT "PK_telegram_link_codes" PRIMARY KEY ("code"), CONSTRAINT "FK_telegram_link_codes_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "telegram_link_codes"`);
    await queryRunner.query(`DROP TABLE "telegram_links"`);
    await queryRunner.query(`DROP INDEX "IDX_files_channel_unique"`);
    await queryRunner.query(`ALTER TABLE "files" DROP COLUMN "height"`);
    await queryRunner.query(`ALTER TABLE "files" DROP COLUMN "width"`);
    await queryRunner.query(`ALTER TABLE "files" DROP COLUMN "caption"`);
    await queryRunner.query(
      `ALTER TABLE "files" DROP COLUMN "telegram_file_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" DROP COLUMN "telegram_unique_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" DROP COLUMN "original_message_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" DROP COLUMN "original_chat_id"`,
    );
    await queryRunner.query(`ALTER TABLE "files" DROP COLUMN "source"`);
    await queryRunner.query(`DROP TYPE "public"."file_source"`);
    await queryRunner.query(
      `ALTER TABLE "telegram_channels" DROP COLUMN "kind"`,
    );
    await queryRunner.query(`DROP TYPE "public"."telegram_channel_kind"`);
  }
}
