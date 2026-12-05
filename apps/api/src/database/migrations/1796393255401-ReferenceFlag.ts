import { MigrationInterface, QueryRunner } from "typeorm";

export class ReferenceFlag1796393255401 implements MigrationInterface {
  name = "ReferenceFlag1796393255401";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "files" ADD "is_reference" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "files" DROP COLUMN "is_reference"`);
  }
}
