import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds the `industry` reference category with the standard industry options
 * used in the Account creation / edit forms.
 *
 * Strategy: INSERT … ON CONFLICT (category, value) DO UPDATE
 * so the migration is idempotent and safe to re-run.
 */
export class SeedIndustryReferenceItems1774800000000 implements MigrationInterface {
  name = 'SeedIndustryReferenceItems1774800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "description", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'industry', 'technology',        'Technology',                  'Software, IT services, and tech companies',              1,  true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'healthcare',        'Healthcare',                  'Hospitals, clinics, and medical services',                2,  true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'finance',           'Finance & Banking',           'Banks, insurance, and financial services',                3,  true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'manufacturing',     'Manufacturing',               'Production, assembly, and industrial operations',         4,  true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'retail',            'Retail',                      'Consumer goods, e-commerce, and retail stores',           5,  true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'education',         'Education',                   'Schools, universities, and training institutions',        6,  true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'government',        'Government',                  'Government agencies and public sector entities',          7,  true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'nonprofit',         'Non-Profit',                  'NGOs, charities, and social enterprises',                 8,  true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'bpo',               'BPO / Outsourcing',           'Business process outsourcing and shared services',        9,  true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'real_estate',       'Real Estate',                 'Property development, leasing, and construction',         10, true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'transportation',    'Transportation & Logistics',  'Freight, shipping, and supply chain services',            11, true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'hospitality',       'Hospitality & Tourism',       'Hotels, restaurants, and travel services',                12, true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'media',             'Media & Entertainment',       'Broadcasting, publishing, and digital content',           13, true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'energy',            'Energy & Utilities',          'Power generation, oil & gas, and utilities',              14, true, true, now(), now()),
        (gen_random_uuid(), 'industry', 'other',             'Other',                       'Industry not listed above',                               15, true, true, now(), now())
      ON CONFLICT ("category", "value") DO UPDATE
        SET
          "label"       = EXCLUDED."label",
          "description" = EXCLUDED."description",
          "sort_order"  = EXCLUDED."sort_order",
          "is_active"   = true,
          "is_system"   = true,
          "updated_at"  = now()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "reference_items"
      WHERE "category" = 'industry'
    `);
  }
}
