import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds `provider_role` reference items into the `reference_items` lookup table.
 *
 * These values classify the functional role a provider performs within the EAP
 * platform.  `is_system = true` prevents end-users from deleting them through
 * the settings UI.
 */
export class SeedProviderRoleReferenceItems1778500000000 implements MigrationInterface {
  name = 'SeedProviderRoleReferenceItems1778500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'provider_role', 'eap_counselor',         'EAP Counselor',            1, true, true, now(), now()),
        (gen_random_uuid(), 'provider_role', 'life_coach',            'Life Coach',               2, true, true, now(), now()),
        (gen_random_uuid(), 'provider_role', 'legal_consultant',      'Legal Consultant',         3, true, true, now(), now()),
        (gen_random_uuid(), 'provider_role', 'financial_consultant',  'Financial Consultant',     4, true, true, now(), now()),
        (gen_random_uuid(), 'provider_role', 'trainer',               'Trainer',                  5, true, true, now(), now()),
        (gen_random_uuid(), 'provider_role', 'consultant_training',   'Consultant - Training',    6, true, true, now(), now())
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "reference_items" WHERE "category" = 'provider_role'
    `);
  }
}
