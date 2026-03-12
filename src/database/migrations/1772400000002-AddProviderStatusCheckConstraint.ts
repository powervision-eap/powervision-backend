import { MigrationInterface, QueryRunner } from 'typeorm';

const VALID_STATUSES = [
  'active',
  'inactive',
  'onboarding',
  'probationary',
  'on_leave',
  'suspended',
  'do_not_assign',
  'terminated',
  'resigned',
  'non_compliant',
  'pending_renewal',
];

export class AddProviderStatusCheckConstraint1772400000002 implements MigrationInterface {
  name = 'AddProviderStatusCheckConstraint1772400000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Widen column to fit longest value ('pending_renewal' = 14 chars; using 30 for safety)
    await queryRunner.query(
      `ALTER TABLE "providers" ALTER COLUMN "provider_status" TYPE varchar(30)`,
    );

    // Backfill any invalid status values to 'active' before adding constraint
    const validList = VALID_STATUSES.map((s) => `'${s}'`).join(',');
    await queryRunner.query(
      `UPDATE "providers" SET "provider_status" = 'active' WHERE "provider_status" NOT IN (${validList})`,
    );

    // Add CHECK constraint
    await queryRunner.query(
      `ALTER TABLE "providers" ADD CONSTRAINT "chk_provider_status" CHECK ("provider_status" IN (${validList}))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "providers" DROP CONSTRAINT IF EXISTS "chk_provider_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "providers" ALTER COLUMN "provider_status" TYPE varchar(20)`,
    );
  }
}
