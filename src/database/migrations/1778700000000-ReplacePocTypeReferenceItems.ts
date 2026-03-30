import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Replaces the original 10 `poc_type` reference items with 8 items that
 * reflect the actual POC roles used in EAP account management.
 *
 * Old items are deactivated (not deleted) to preserve FK integrity on any
 * existing account_poc rows that reference those designation values.  New
 * items are upserted so the migration is idempotent.
 */
export class ReplacePocTypeReferenceItems1778700000000 implements MigrationInterface {
  name = 'ReplacePocTypeReferenceItems1778700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Deactivate all 10 old poc_type items
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_active" = false, "updated_at" = now()
      WHERE "category" = 'poc_type'
        AND "value" IN (
          'hr_contact', 'billing_contact', 'operations', 'wellness_coordinator',
          'it_contact', 'executive', 'admin', 'other', 'data_privacy', 'critical_case'
        )
    `);

    // Step 2: Insert 8 new poc_type items
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'poc_type', 'primary_eap_poc',               'Primary EAP POC',                1, true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'alternate_eap_poc',             'Alternate EAP POC',              2, true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'billing_poc',                   'Billing POC',                    3, true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'primary_critical_case_poc',     'Primary Critical Case POC',      4, true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'alternate_critical_case_poc',   'Alternate Critical Case POC',    5, true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'abuse_case_poc',                'Abuse Case POC',                 6, true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'breach_of_company_policy_poc',  'Breach of Company Policy POC',   7, true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'data_privacy_poc',              'Data Privacy POC',               8, true, true, now(), now())
      ON CONFLICT ("category", "value") WHERE "account_id" IS NULL AND "deleted_at" IS NULL
      DO UPDATE SET
        "is_active"  = true,
        "label"      = EXCLUDED."label",
        "updated_at" = now()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Deactivate new items
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_active" = false, "updated_at" = now()
      WHERE "category" = 'poc_type'
        AND "value" IN (
          'primary_eap_poc', 'alternate_eap_poc', 'billing_poc',
          'primary_critical_case_poc', 'alternate_critical_case_poc',
          'abuse_case_poc', 'breach_of_company_policy_poc', 'data_privacy_poc'
        )
    `);

    // Reactivate old items
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_active" = true, "updated_at" = now()
      WHERE "category" = 'poc_type'
        AND "value" IN (
          'hr_contact', 'billing_contact', 'operations', 'wellness_coordinator',
          'it_contact', 'executive', 'admin', 'other', 'data_privacy', 'critical_case'
        )
    `);
  }
}
