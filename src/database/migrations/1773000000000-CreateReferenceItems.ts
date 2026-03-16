import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates the `reference_items` lookup table and seeds it with the initial
 * set of platform reference data.
 *
 * Categories seeded:
 *  - license_type      — provider credential types (is_system: true)
 *  - provider_type     — employment / engagement classification
 *  - specialization    — counseling specialization areas (is_system: true, matches
 *                        existing PROVIDER_SPECIALIZATIONS enum in provider.entity.ts)
 *  - service_type      — provider-level service assignments (individual counseling,
 *                        group session, training).  DISTINCT from ServiceCode entity
 *                        which covers billing service codes — different domain concept.
 *  - modality          — session delivery mode
 *  - eap_plan_type     — EAP plan tier
 *  - language          — languages a provider can conduct sessions in (forward-looking;
 *                        no languages column on providers yet — captured in frontend state)
 */
export class CreateReferenceItems1773000000000 implements MigrationInterface {
  name = 'CreateReferenceItems1773000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ------------------------------------------------------------------ table
    await queryRunner.query(`
      CREATE TABLE "reference_items" (
        "id"          UUID          NOT NULL DEFAULT gen_random_uuid(),
        "created_at"  TIMESTAMPTZ   NOT NULL DEFAULT now(),
        "created_by"  UUID          NULL,
        "updated_at"  TIMESTAMPTZ   NOT NULL DEFAULT now(),
        "updated_by"  UUID          NULL,
        "deleted_at"  TIMESTAMPTZ   NULL,
        "category"    VARCHAR(100)  NOT NULL,
        "value"       VARCHAR(100)  NOT NULL,
        "label"       VARCHAR(255)  NOT NULL,
        "description" TEXT          NULL,
        "sort_order"  INTEGER       NOT NULL DEFAULT 0,
        "is_active"   BOOLEAN       NOT NULL DEFAULT true,
        "is_system"   BOOLEAN       NOT NULL DEFAULT false,
        "metadata"    JSONB         NULL,
        CONSTRAINT "PK_reference_items" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_reference_items_category_value" UNIQUE ("category", "value")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_reference_items_category" ON "reference_items" ("category")
    `);

    // ------------------------------------------------------------------ seed
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "description", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        -- license_type (is_system = true — matches existing credentialing data)
        (gen_random_uuid(), 'license_type', 'lpc',  'LPC - Licensed Professional Counselor', NULL, 1,  true, true, now(), now()),
        (gen_random_uuid(), 'license_type', 'lcsw', 'LCSW - Licensed Clinical Social Worker', NULL, 2, true, true, now(), now()),
        (gen_random_uuid(), 'license_type', 'lmft', 'LMFT - Licensed Marriage and Family Therapist', NULL, 3, true, true, now(), now()),
        (gen_random_uuid(), 'license_type', 'psyd', 'PsyD - Doctor of Psychology', NULL, 4, true, true, now(), now()),
        (gen_random_uuid(), 'license_type', 'phd',  'PhD - Doctor of Philosophy (Psychology)', NULL, 5, true, true, now(), now()),
        (gen_random_uuid(), 'license_type', 'rn',   'RN - Registered Nurse', NULL, 6, true, true, now(), now()),

        -- provider_type
        (gen_random_uuid(), 'provider_type', 'full_time',  'Full-time', NULL, 1, true, false, now(), now()),
        (gen_random_uuid(), 'provider_type', 'part_time',  'Part-time', NULL, 2, true, false, now(), now()),
        (gen_random_uuid(), 'provider_type', 'consultant', 'Consultant', NULL, 3, true, false, now(), now()),
        (gen_random_uuid(), 'provider_type', 'intern',     'Intern', NULL, 4, true, false, now(), now()),

        -- specialization (is_system = true — values MUST match PROVIDER_SPECIALIZATIONS)
        (gen_random_uuid(), 'specialization', 'anxiety',            'Anxiety',                   NULL, 1,  true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'depression',         'Depression',                NULL, 2,  true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'stress_management',  'Stress Management',         NULL, 3,  true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'grief_counseling',   'Grief Counseling',          NULL, 4,  true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'substance_abuse',    'Substance Abuse',           NULL, 5,  true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'relationship_issues','Relationship Issues',       NULL, 6,  true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'workplace_conflict', 'Workplace Conflict',        NULL, 7,  true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'trauma',             'Trauma',                    NULL, 8,  true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'anger_management',   'Anger Management',          NULL, 9,  true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'family_therapy',     'Family Therapy',            NULL, 10, true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'career_counseling',  'Career Counseling',         NULL, 11, true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'financial_wellness', 'Financial Wellness',        NULL, 12, true, true, now(), now()),
        (gen_random_uuid(), 'specialization', 'crisis_intervention','Crisis Intervention',       NULL, 13, true, true, now(), now()),

        -- service_type (provider-level, not billing codes — see ServiceCode entity for billing)
        (gen_random_uuid(), 'service_type', 'individual_counseling', 'Individual Counseling', NULL, 1, true, false, now(), now()),
        (gen_random_uuid(), 'service_type', 'group_session',         'Group Session',         NULL, 2, true, false, now(), now()),
        (gen_random_uuid(), 'service_type', 'training',              'Training',              NULL, 3, true, false, now(), now()),

        -- modality
        (gen_random_uuid(), 'modality', 'virtual',       'Virtual / Telehealth',   NULL, 1, true, false, now(), now()),
        (gen_random_uuid(), 'modality', 'pv_office',     'PowerVision Office',     NULL, 2, true, false, now(), now()),
        (gen_random_uuid(), 'modality', 'client_office', 'Client Site / Onsite',   NULL, 3, true, false, now(), now()),

        -- eap_plan_type
        (gen_random_uuid(), 'eap_plan_type', 'basic',    'Basic',    NULL, 1, true, false, now(), now()),
        (gen_random_uuid(), 'eap_plan_type', 'standard', 'Standard', NULL, 2, true, false, now(), now()),
        (gen_random_uuid(), 'eap_plan_type', 'family',   'Family',   NULL, 3, true, false, now(), now()),

        -- language (forward-looking: no providers.languages column yet — captured in frontend state)
        (gen_random_uuid(), 'language', 'en', 'English',    NULL, 1, true, false, now(), now()),
        (gen_random_uuid(), 'language', 'es', 'Spanish',    NULL, 2, true, false, now(), now()),
        (gen_random_uuid(), 'language', 'fr', 'French',     NULL, 3, true, false, now(), now()),
        (gen_random_uuid(), 'language', 'zh', 'Mandarin',   NULL, 4, true, false, now(), now()),
        (gen_random_uuid(), 'language', 'ko', 'Korean',     NULL, 5, true, false, now(), now()),
        (gen_random_uuid(), 'language', 'vi', 'Vietnamese', NULL, 6, true, false, now(), now()),
        (gen_random_uuid(), 'language', 'ar', 'Arabic',     NULL, 7, true, false, now(), now())
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "reference_items"`);
  }
}
