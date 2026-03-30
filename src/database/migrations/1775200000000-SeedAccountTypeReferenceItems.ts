import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds the `account_type` reference category used by the Account form dropdown.
 *
 * Existing entity values (government_agency, ngo, private_company) are preserved
 * plus additional types for common EAP client categories.
 *
 * Idempotent — ON CONFLICT (category, value) DO NOTHING.
 */
export class SeedAccountTypeReferenceItems1775200000000 implements MigrationInterface {
  name = 'SeedAccountTypeReferenceItems1775200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO reference_items
        (id, category, value, label, sort_order, is_active, is_system, created_at, updated_at)
      VALUES
        (gen_random_uuid(), 'account_type', 'private_company',     'Private Company',              1,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'government_agency',   'Government Agency',            2,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'ngo',                 'NGO / Non-Profit',             3,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'cooperative',         'Cooperative',                  4,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'educational',         'Educational Institution',      5,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'healthcare',          'Healthcare Organization',      6,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'financial',           'Financial Institution',        7,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'bpo',                 'BPO / Outsourcing',            8,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'multinational',       'Multinational Corporation',    9,  true, true, now(), now()),
        (gen_random_uuid(), 'account_type', 'sme',                 'Small & Medium Enterprise',    10, true, true, now(), now())
      ON CONFLICT (category, value) DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM reference_items WHERE category = 'account_type'
    `);
  }
}
