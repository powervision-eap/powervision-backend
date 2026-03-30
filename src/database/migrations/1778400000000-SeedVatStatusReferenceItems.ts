import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds `vat_status` reference items into the `reference_items` lookup table.
 *
 * Values match the hardcoded VAT_STATUS enum previously defined in
 * account.entity.ts (now removed).  Moving these to reference data allows
 * admins to manage labels without a code deployment.
 *
 * `is_system = true` prevents end-users from deleting them through the
 * settings UI.
 */
export class SeedVatStatusReferenceItems1778400000000 implements MigrationInterface {
  name = 'SeedVatStatusReferenceItems1778400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'vat_status', 'vat_registered', 'VAT Registered',      1, true, true, now(), now()),
        (gen_random_uuid(), 'vat_status', 'non_vat',        'Non-VAT Registered',  2, true, true, now(), now()),
        (gen_random_uuid(), 'vat_status', 'vat_exempt',     'VAT-Exempt',          3, true, true, now(), now()),
        (gen_random_uuid(), 'vat_status', 'zero_rated',     'Zero-Rated',          4, true, true, now(), now())
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "reference_items" WHERE "category" = 'vat_status'
    `);
  }
}
