import { MigrationInterface, QueryRunner } from 'typeorm';

const LEGACY_VALID_STATUSES = [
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
  // New employment-status values — included so down() can safely constrain them
  'full_time',
  'part_time',
  'consultant',
];

/** Provider status reference items to seed into reference_items table. */
const PROVIDER_STATUS_ITEMS: {
  value: string;
  label: string;
  description: string;
  sortOrder: number;
}[] = [
  {
    value: 'full_time',
    label: 'Full-time',
    description: 'Provider is employed on a full-time basis.',
    sortOrder: 1,
  },
  {
    value: 'part_time',
    label: 'Part-time',
    description: 'Provider is employed on a part-time basis.',
    sortOrder: 2,
  },
  {
    value: 'consultant',
    label: 'Consultant',
    description: 'Provider engaged as an independent consultant.',
    sortOrder: 3,
  },
];

/**
 * Removes the hardcoded CHECK constraint on providers.provider_status so that
 * any admin-configured reference-data value (category: provider_status) is accepted.
 * Widens the column from varchar(30) to varchar(100) to match reference_items.value.
 * Seeds provider_status reference items into reference_items table.
 */
export class DropProviderStatusCheckConstraint1780100000000 implements MigrationInterface {
  name = 'DropProviderStatusCheckConstraint1780100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Drop CHECK constraint and widen column
    await queryRunner.query(
      `ALTER TABLE "providers" DROP CONSTRAINT IF EXISTS "chk_provider_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "providers" ALTER COLUMN "provider_status" TYPE varchar(100)`,
    );

    // 2. Insert provider_status reference items (ON CONFLICT skip — idempotent)
    for (const item of PROVIDER_STATUS_ITEMS) {
      await queryRunner.query(
        `INSERT INTO "reference_items" ("id", "category", "value", "label", "description", "sort_order", "is_active", "is_system", "created_at", "updated_at")
         VALUES (gen_random_uuid(), 'provider_status', $1, $2, $3, $4, true, false, now(), now())
         ON CONFLICT ("category", "value") WHERE "account_id" IS NULL AND "deleted_at" IS NULL DO NOTHING`,
        [item.value, item.label, item.description, item.sortOrder],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove provider_status reference items
    await queryRunner.query(`DELETE FROM "reference_items" WHERE "category" = 'provider_status'`);
    // Reset any providers with non-legacy status values before re-adding CHECK constraint
    const validList = LEGACY_VALID_STATUSES.map((s) => `'${s}'`).join(', ');
    await queryRunner.query(
      `UPDATE "providers" SET "provider_status" = 'active' WHERE "provider_status" NOT IN (${validList})`,
    );
    // Restore the original varchar(30) length
    await queryRunner.query(
      `ALTER TABLE "providers" ALTER COLUMN "provider_status" TYPE varchar(30)`,
    );
    // Re-add the CHECK constraint with the original 11 values
    await queryRunner.query(
      `ALTER TABLE "providers" ADD CONSTRAINT "chk_provider_status" CHECK ("provider_status" IN (${validList}))`,
    );
  }
}
