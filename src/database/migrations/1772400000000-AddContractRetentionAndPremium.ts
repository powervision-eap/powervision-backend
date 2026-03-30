import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddContractRetentionAndPremium1772400000000 implements MigrationInterface {
  name = 'AddContractRetentionAndPremium1772400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD COLUMN IF NOT EXISTS "retention_period_months" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD COLUMN IF NOT EXISTS "premium_access" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN IF EXISTS "premium_access"`);
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP COLUMN IF EXISTS "retention_period_months"`,
    );
  }
}
