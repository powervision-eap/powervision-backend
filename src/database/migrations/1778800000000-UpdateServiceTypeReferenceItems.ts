import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Expands the `service_type` reference category to reflect the full set of
 * EAP service offerings across Individual and Organisational streams.
 *
 * Changes:
 *  1. Attaches metadata (serviceCategory, includeInUtilization,
 *     includeInProgramRate) and updates sort_order on the two existing active
 *     items (individual_counseling → pos 2, group_session → pos 7).
 *  2. Deactivates `training` (replaced by more granular org-service items).
 *  3. Inserts 12 new items (is_system = true) that fill out the full list.
 *
 * Note on sort_order gaps:
 *   Position 2 = individual_counseling (existing)
 *   Position 7 = group_session (existing)
 *   All other positions are filled by the new items below.
 */
export class UpdateServiceTypeReferenceItems1778800000000 implements MigrationInterface {
  name = 'UpdateServiceTypeReferenceItems1778800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Update metadata and sort_order on existing items
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "metadata"    = '{"serviceCategory": "Individual Service", "includeInUtilization": true, "includeInProgramRate": true}'::jsonb,
          "sort_order"  = 2,
          "updated_at"  = now()
      WHERE "category" = 'service_type' AND "value" = 'individual_counseling'
    `);

    await queryRunner.query(`
      UPDATE "reference_items"
      SET "metadata"    = '{"serviceCategory": "Organizational Service", "includeInUtilization": false, "includeInProgramRate": true}'::jsonb,
          "sort_order"  = 7,
          "updated_at"  = now()
      WHERE "category" = 'service_type' AND "value" = 'group_session'
    `);

    // Step 2: Deactivate training
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_active" = false, "updated_at" = now()
      WHERE "category" = 'service_type' AND "value" = 'training'
    `);

    // Step 3: Insert 12 new service_type items
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "sort_order", "is_active", "is_system", "metadata", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'service_type', 'hotline_crisis_call',             'Hotline - Crisis Call',                            1,  true, true, '{"serviceCategory": "Individual Service",     "includeInUtilization": true,  "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'relationship_counseling',         'Relationship Counseling',                          3,  true, true, '{"serviceCategory": "Individual Service",     "includeInUtilization": true,  "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'financial_consultation',          'Financial Consultation',                           4,  true, true, '{"serviceCategory": "Individual Service",     "includeInUtilization": true,  "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'legal_consultation',              'Legal Consultation',                               5,  true, true, '{"serviceCategory": "Individual Service",     "includeInUtilization": true,  "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'management_consultation',         'Management Consultation',                          6,  true, true, '{"serviceCategory": "Organizational Service", "includeInUtilization": false, "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'learning_session',                'Learning Session',                                 8,  true, true, '{"serviceCategory": "Organizational Service", "includeInUtilization": false, "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'workplace_wellbeing_training',    'Workplace Wellbeing Training',                     9,  true, true, '{"serviceCategory": "Organizational Service", "includeInUtilization": false, "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'mental_health_policy_review',     'Mental Health Policy Review and Consultation',     10, true, true, '{"serviceCategory": "Organizational Service", "includeInUtilization": false, "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'promotional_activity_assistance', 'Promotional Activity Assistance',                  11, true, true, '{"serviceCategory": "Organizational Service", "includeInUtilization": false, "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'management_referral',             'Management Referral',                              12, true, true, '{"serviceCategory": "Organizational Service", "includeInUtilization": false, "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'client_meeting',                  'Client Meeting',                                   13, true, true, '{"serviceCategory": "Organizational Service", "includeInUtilization": false, "includeInProgramRate": true}'::jsonb,  now(), now()),
        (gen_random_uuid(), 'service_type', 'eap_orientation',                 'EAP Orientation',                                  14, true, true, '{"serviceCategory": "Organizational Service", "includeInUtilization": false, "includeInProgramRate": true}'::jsonb,  now(), now())
      ON CONFLICT ("category", "value") WHERE "account_id" IS NULL AND "deleted_at" IS NULL
      DO UPDATE SET
        "is_active"   = true,
        "label"       = EXCLUDED."label",
        "sort_order"  = EXCLUDED."sort_order",
        "metadata"    = EXCLUDED."metadata",
        "updated_at"  = now()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Delete the 12 newly inserted items
    await queryRunner.query(`
      DELETE FROM "reference_items"
      WHERE "category" = 'service_type'
        AND "value" IN (
          'hotline_crisis_call', 'relationship_counseling', 'financial_consultation',
          'legal_consultation', 'management_consultation', 'learning_session',
          'workplace_wellbeing_training', 'mental_health_policy_review',
          'promotional_activity_assistance', 'management_referral',
          'client_meeting', 'eap_orientation'
        )
    `);

    // Reactivate training
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_active" = true, "updated_at" = now()
      WHERE "category" = 'service_type' AND "value" = 'training'
    `);

    // Restore original sort_order and clear metadata on existing items
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "metadata" = NULL, "sort_order" = 1, "updated_at" = now()
      WHERE "category" = 'service_type' AND "value" = 'individual_counseling'
    `);

    await queryRunner.query(`
      UPDATE "reference_items"
      SET "metadata" = NULL, "sort_order" = 2, "updated_at" = now()
      WHERE "category" = 'service_type' AND "value" = 'group_session'
    `);
  }
}
