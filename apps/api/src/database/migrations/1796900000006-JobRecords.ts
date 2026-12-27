import { MigrationInterface, QueryRunner } from "typeorm";

export class JobRecords1796900000006 implements MigrationInterface {
  name = "JobRecords1796900000006";
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE job_records (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      queue varchar(120) NOT NULL,
      bull_job_id varchar(160) NOT NULL,
      type varchar(80) NOT NULL,
      target_id varchar(160),
      status varchar(24) NOT NULL DEFAULT 'waiting',
      progress integer NOT NULL DEFAULT 0,
      error varchar(240),
      attempts integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      started_at timestamptz,
      finished_at timestamptz,
      CONSTRAINT job_records_queue_job_unique UNIQUE (queue, bull_job_id)
    )`);
    await queryRunner.query(`CREATE INDEX job_records_status_created_idx ON job_records (status, created_at DESC)`);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE job_records`);
  }
}
