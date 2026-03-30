import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates the source_triggers and source_trigger_subcategories tables and seeds
 * the canonical "Source or Trigger of Problem" categories from the
 * "Presenting Problem, Source or Trigger of Problem and Case Status List"
 * reference document.
 *
 * Naming convention:
 *   Main trigger codes  → ST_<ABBR>           (e.g. ST_WORK, ST_FAMILY)
 *   Sub-option codes    → <PARENT_ABBR>_<SUB>  (e.g. STW_ADJUSTMENT, STF_PARENTING)
 *
 * Canonical UUIDs for main categories (stable across environments):
 *   ST_WORK      00000000-0000-0000-0000-000000000401
 *   ST_PARTNER   00000000-0000-0000-0000-000000000402
 *   ST_FAMILY    00000000-0000-0000-0000-000000000403
 *   ST_PERSONAL  00000000-0000-0000-0000-000000000404
 *   ST_NO_SHOW   00000000-0000-0000-0000-000000000405
 *
 * Sub-options are stored in source_triggers using the parent_trigger_id self-reference
 * (same pattern as problem_categories + parentCategoryId). gen_random_uuid() is used
 * for sub-option IDs since they are numerous.
 *
 * Idempotent — main categories use ON CONFLICT (code) DO UPDATE;
 * sub-options use ON CONFLICT (code) DO NOTHING.
 */
export class SeedSourceTriggerCategories1775700000000 implements MigrationInterface {
  name = 'SeedSourceTriggerCategories1775700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Step 1: Create source_triggers table ────────────────────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "source_triggers" (
        "id"               uuid                     NOT NULL DEFAULT gen_random_uuid(),
        "created_at"       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "created_by"       uuid,
        "updated_at"       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_by"       uuid,
        "deleted_at"       TIMESTAMP WITH TIME ZONE,
        "name"             character varying(100)   NOT NULL,
        "code"             character varying(20)    NOT NULL,
        "description"      character varying(500),
        "type"             character varying(20),
        "sequence"         integer                  NOT NULL DEFAULT 0,
        "is_active"        boolean                  NOT NULL DEFAULT true,
        "parent_trigger_id" uuid,
        CONSTRAINT "PK_source_triggers" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_source_triggers_code" UNIQUE ("code"),
        CONSTRAINT "FK_source_triggers_parent" FOREIGN KEY ("parent_trigger_id")
          REFERENCES "source_triggers" ("id") ON DELETE SET NULL
      )
    `);

    // ── Step 2: Create source_trigger_subcategories table ───────────────────
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "source_trigger_subcategories" (
        "id"          uuid                     NOT NULL DEFAULT gen_random_uuid(),
        "created_at"  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "created_by"  uuid,
        "updated_at"  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_by"  uuid,
        "deleted_at"  TIMESTAMP WITH TIME ZONE,
        "trigger_id"  uuid                     NOT NULL,
        "name"        character varying(100)   NOT NULL,
        "code"        character varying(20)    NOT NULL,
        "description" character varying(500),
        "is_active"   boolean                  NOT NULL DEFAULT true,
        CONSTRAINT "PK_source_trigger_subcategories" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_source_trigger_subcategories_code" UNIQUE ("code"),
        CONSTRAINT "FK_source_trigger_subcategories_trigger" FOREIGN KEY ("trigger_id")
          REFERENCES "source_triggers" ("id") ON DELETE CASCADE
      )
    `);

    // ── Step 3: Upsert 5 main source/trigger categories ─────────────────────
    await queryRunner.query(`
      INSERT INTO "source_triggers"
        ("id", "name", "code", "description", "type", "sequence", "is_active", "parent_trigger_id", "created_at", "updated_at")
      VALUES
        (
          '00000000-0000-0000-0000-000000000401',
          'Work Related',
          'ST_WORK',
          'Work-related triggers: adjustment issues, colleague conflicts, workload concerns.',
          'work',
          1, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000402',
          'Partner Related',
          'ST_PARTNER',
          'Triggers originating from partner or couple relationship concerns.',
          'partner',
          2, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000403',
          'Family Related',
          'ST_FAMILY',
          'Family-related triggers: obligations, parenting, and family member conflicts.',
          'family',
          3, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000404',
          'Personal Related',
          'ST_PERSONAL',
          'Personal triggers: mental health, physical health, mood dysregulation.',
          'personal',
          4, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000405',
          'No Show',
          'ST_NO_SHOW',
          'Case opened but client did not attend the scheduled session.',
          'no_show',
          5, true, NULL, now(), now()
        )
      ON CONFLICT ("code") DO UPDATE SET
        "name"            = EXCLUDED."name",
        "description"     = EXCLUDED."description",
        "type"            = EXCLUDED."type",
        "sequence"        = EXCLUDED."sequence",
        "is_active"       = true,
        "deleted_at"      = NULL,
        "updated_at"      = now()
    `);

    // ── Step 4: Seed sub-options (stored in source_triggers via parent_trigger_id) ──
    // Uses gen_random_uuid() — not canonical since sub-options are numerous.
    // ON CONFLICT (code) DO NOTHING — idempotent, safe to re-run.
    await queryRunner.query(`
      INSERT INTO "source_triggers"
        ("id", "name", "code", "description", "type", "sequence", "is_active", "parent_trigger_id", "created_at", "updated_at")
      VALUES

        -- Work Related sub-options (parent: ST_WORK 0401)
        (gen_random_uuid(), 'Adjustment Issues',          'STW_ADJUSTMENT',  NULL, 'work', 1, true, '00000000-0000-0000-0000-000000000401', now(), now()),
        (gen_random_uuid(), 'Conflict with Colleague',    'STW_COLLEAGUE',   NULL, 'work', 2, true, '00000000-0000-0000-0000-000000000401', now(), now()),
        (gen_random_uuid(), 'Conflict with People Lead',  'STW_PEOPLE_LEAD', NULL, 'work', 3, true, '00000000-0000-0000-0000-000000000401', now(), now()),
        (gen_random_uuid(), 'Job or Skills Mismatch',     'STW_JOB_MISMATCH',NULL, 'work', 4, true, '00000000-0000-0000-0000-000000000401', now(), now()),
        (gen_random_uuid(), 'Schedule',                   'STW_SCHEDULE',    NULL, 'work', 5, true, '00000000-0000-0000-0000-000000000401', now(), now()),
        (gen_random_uuid(), 'Work Demand or Workload',    'STW_WORKLOAD',    NULL, 'work', 6, true, '00000000-0000-0000-0000-000000000401', now(), now()),
        (gen_random_uuid(), 'Work Related – Others',      'STW_OTHERS',      NULL, 'work', 7, true, '00000000-0000-0000-0000-000000000401', now(), now()),

        -- Partner Related sub-options (parent: ST_PARTNER 0402)
        (gen_random_uuid(), 'Partner Related',            'STP_PARTNER',     NULL, 'partner', 1, true, '00000000-0000-0000-0000-000000000402', now(), now()),

        -- Family Related sub-options (parent: ST_FAMILY 0403)
        (gen_random_uuid(), 'Family Obligations or Responsibilities', 'STF_OBLIGATIONS', NULL, 'family', 1, true, '00000000-0000-0000-0000-000000000403', now(), now()),
        (gen_random_uuid(), 'Parenting Children',                    'STF_PARENTING',   NULL, 'family', 2, true, '00000000-0000-0000-0000-000000000403', now(), now()),
        (gen_random_uuid(), 'Conflict with Family Members',          'STF_CONFLICT',    NULL, 'family', 3, true, '00000000-0000-0000-0000-000000000403', now(), now()),
        (gen_random_uuid(), 'Family Related – Others',               'STF_OTHERS',      NULL, 'family', 4, true, '00000000-0000-0000-0000-000000000403', now(), now()),

        -- Personal Related sub-options (parent: ST_PERSONAL 0404)
        (gen_random_uuid(), 'Mental-Health Related Condition',   'STPE_MENTAL',    NULL, 'personal', 1, true, '00000000-0000-0000-0000-000000000404', now(), now()),
        (gen_random_uuid(), 'Physical-Health Related Condition', 'STPE_PHYSICAL',  NULL, 'personal', 2, true, '00000000-0000-0000-0000-000000000404', now(), now()),
        (gen_random_uuid(), 'Low Mood or Mood Dysregulation',    'STPE_LOW_MOOD',  NULL, 'personal', 3, true, '00000000-0000-0000-0000-000000000404', now(), now()),
        (gen_random_uuid(), 'Personal – Others',                 'STPE_OTHERS',    NULL, 'personal', 4, true, '00000000-0000-0000-0000-000000000404', now(), now()),

        -- No Show sub-options (parent: ST_NO_SHOW 0405)
        (gen_random_uuid(), 'Unspecified',                       'STN_UNSPECIFIED',NULL, 'no_show', 1, true, '00000000-0000-0000-0000-000000000405', now(), now())

      ON CONFLICT ("code") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Remove all sub-options seeded by this migration
    await queryRunner.query(`
      DELETE FROM "source_triggers"
      WHERE "code" IN (
        'STW_ADJUSTMENT', 'STW_COLLEAGUE', 'STW_PEOPLE_LEAD', 'STW_JOB_MISMATCH',
        'STW_SCHEDULE', 'STW_WORKLOAD', 'STW_OTHERS',
        'STP_PARTNER',
        'STF_OBLIGATIONS', 'STF_PARENTING', 'STF_CONFLICT', 'STF_OTHERS',
        'STPE_MENTAL', 'STPE_PHYSICAL', 'STPE_LOW_MOOD', 'STPE_OTHERS',
        'STN_UNSPECIFIED'
      )
    `);

    // Step 2: Remove 5 main trigger categories
    await queryRunner.query(`
      DELETE FROM "source_triggers"
      WHERE "code" IN ('ST_WORK', 'ST_PARTNER', 'ST_FAMILY', 'ST_PERSONAL', 'ST_NO_SHOW')
    `);

    // Step 3: Drop tables
    await queryRunner.query(`DROP TABLE IF EXISTS "source_trigger_subcategories"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "source_triggers"`);
  }
}
