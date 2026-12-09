import { MigrationInterface, QueryRunner } from "typeorm";

export class AdminAuditLog1796393255405 implements MigrationInterface {
  name = "AdminAuditLog1796393255405";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "admin_audit_logs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "actor_id" uuid NOT NULL, "action" varchar(80) NOT NULL, "target_type" varchar(50) NOT NULL, "target_id" uuid, "details" jsonb NOT NULL DEFAULT '{}'::jsonb, "created_at" timestamptz NOT NULL DEFAULT now(), CONSTRAINT "PK_admin_audit_logs" PRIMARY KEY ("id"), CONSTRAINT "FK_admin_audit_actor" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_admin_audit_logs_actor_created" ON "admin_audit_logs" ("actor_id", "created_at")`,
    );
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "admin_audit_logs"`);
  }
}
