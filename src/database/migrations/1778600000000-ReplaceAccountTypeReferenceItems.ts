import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Replaces the original 10 `account_type` reference items with 14 items that
 * reflect the actual client segmentation used by the EAP operations team.
 *
 * Old items are deactivated (not deleted) to preserve FK integrity on any
 * existing account rows that reference those values.  New items are upserted
 * so the migration is idempotent.
 */
export class ReplaceAccountTypeReferenceItems1778600000000 implements MigrationInterface {
  name = 'ReplaceAccountTypeReferenceItems1778600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Deactivate all 10 old account_type items
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_active" = false, "updated_at" = now()
      WHERE "category" = 'account_type'
        AND "value" IN (
          'private_company', 'government_agency', 'ngo', 'cooperative',
          'educational', 'healthcare', 'financial', 'bpo', 'multinational', 'sme'
        )
    `);

    // Step 2: Insert 14 new account_type items
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'account_type', 'direct_client',       'Direct Client',                1,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'cca',                 'CCA',                          2,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'bss',                 'BSS',                          3,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'llibi',               'LLIBI',                        4,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'telus_au',            'TELUS Health - Australia',     5,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'telus_ca',            'TELUS Health - Canada',        6,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'telus_bupa',          'TELUS Health - BUPA',          7,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'telus_generali',      'TELUS Health - Generali',      8,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'telus_unknown',       'TELUS Health - Unknown Entity',9,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'unknown_company',     'Unknown Company Tagging',      10, true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'terminated_company',  'Terminated Company',           11, true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'project_gemini',      'Project Gemini',               12, true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'project_libra',       'Project Libra',                13, true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'project_pandanggo',   'Project Pandanggo',            14, true, true, now(), now())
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
      WHERE "category" = 'account_type'
        AND "value" IN (
          'direct_client', 'cca', 'bss', 'llibi',
          'telus_au', 'telus_ca', 'telus_bupa', 'telus_generali', 'telus_unknown',
          'unknown_company', 'terminated_company',
          'project_gemini', 'project_libra', 'project_pandanggo'
        )
    `);

    // Reactivate old items
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_active" = true, "updated_at" = now()
      WHERE "category" = 'account_type'
        AND "value" IN (
          'private_company', 'government_agency', 'ngo', 'cooperative',
          'educational', 'healthcare', 'financial', 'bpo', 'multinational', 'sme'
        )
    `);
  }
}
