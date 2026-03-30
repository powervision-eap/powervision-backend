import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddContractMobilizationFee1772900000000 implements MigrationInterface {
  name = 'AddContractMobilizationFee1772900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "contracts"
         ADD COLUMN IF NOT EXISTS "mobilization_fee"       DECIMAL(12,2) NULL,
         ADD COLUMN IF NOT EXISTS "mobilization_fee_notes" TEXT          NULL`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "contracts"."mobilization_fee" IS 'Optional one-time mobilization fee charged at contract start'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "contracts"
         DROP COLUMN IF EXISTS "mobilization_fee",
         DROP COLUMN IF EXISTS "mobilization_fee_notes"`,
    );
  }
}
