import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds `hotline_call_type` reference items into the `reference_items` lookup table.
 *
 * These values classify inbound hotline contacts and are used by the hotline
 * call log form dropdown.  `is_system = true` prevents end-users from deleting
 * them through the settings UI.
 */
export class SeedHotlineCallTypeReferenceItems1778300000000 implements MigrationInterface {
  name = 'SeedHotlineCallTypeReferenceItems1778300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'hotline_call_type', 'inquiry',       'Inquiry',       1, true, true, now(), now()),
        (gen_random_uuid(), 'hotline_call_type', 'wrong_number',  'Wrong Number',  2, true, true, now(), now()),
        (gen_random_uuid(), 'hotline_call_type', 'request',       'Request',       3, true, true, now(), now()),
        (gen_random_uuid(), 'hotline_call_type', 'missed_call',   'Missed Call',   4, true, true, now(), now()),
        (gen_random_uuid(), 'hotline_call_type', 'other_unknown', 'Other/Unknown', 5, true, true, now(), now())
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "reference_items" WHERE "category" = 'hotline_call_type'
    `);
  }
}
