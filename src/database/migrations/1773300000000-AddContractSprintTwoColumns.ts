import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddContractSprintTwoColumns1773300000000 implements MigrationInterface {
  name = 'AddContractSprintTwoColumns1773300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // G2-B: billing_frequency + billing_timing
    await queryRunner.query(`
      ALTER TABLE "contracts"
        ADD COLUMN IF NOT EXISTS "billing_frequency" varchar(30) DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS "billing_timing" varchar(30) DEFAULT NULL
    `);

    // G2-C: post_employment_sessions_allowed
    await queryRunner.query(`
      ALTER TABLE "contracts"
        ADD COLUMN IF NOT EXISTS "post_employment_sessions_allowed" int DEFAULT NULL
    `);

    // G2-D: cases_completion_window_months
    await queryRunner.query(`
      ALTER TABLE "contracts"
        ADD COLUMN IF NOT EXISTS "cases_completion_window_months" int DEFAULT NULL
    `);

    // G2-E: is_extension
    await queryRunner.query(`
      ALTER TABLE "contracts"
        ADD COLUMN IF NOT EXISTS "is_extension" boolean DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN IF EXISTS "is_extension"`);
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP COLUMN IF EXISTS "cases_completion_window_months"`,
    );
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP COLUMN IF EXISTS "post_employment_sessions_allowed"`,
    );
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN IF EXISTS "billing_timing"`);
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN IF EXISTS "billing_frequency"`);
  }
}
