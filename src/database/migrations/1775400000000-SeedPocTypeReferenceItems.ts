import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds `poc_type` reference items into the `reference_items` lookup table.
 *
 * These values standardise the free-text `designation` field on `account_pocs`
 * and should be used as the allowed set when the UI renders a POC type
 * dropdown.  `is_system = true` prevents end-users from deleting them through
 * the settings UI.
 */
export class SeedPocTypeReferenceItems1775400000000 implements MigrationInterface {
  name = 'SeedPocTypeReferenceItems1775400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "description", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'poc_type', 'hr_contact',          'HR Contact',           'Primary Human Resources point of contact',        1,  true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'billing_contact',     'Billing Contact',      'Handles invoicing and financial matters',          2,  true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'operations',          'Operations',           'Operational and logistics coordination',           3,  true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'wellness_coordinator','Wellness Coordinator', 'Oversees employee wellness and EAP programs',      4,  true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'it_contact',          'IT Contact',           'Technical and system access coordination',         5,  true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'executive',           'Executive',            'C-level or senior management representative',      6,  true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'admin',               'Administrative',       'General administrative and scheduling contact',    7,  true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'other',               'Other',                NULL,                                               8,  true, true, now(), now())
      ON CONFLICT ("category", "value") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "reference_items" WHERE "category" = 'poc_type'
    `);
  }
}
