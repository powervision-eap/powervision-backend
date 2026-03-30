import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds the canonical Primary Presenting Issue categories from the
 * "Presenting Problem, Source or Trigger of Problem and Case Status List"
 * reference document.
 *
 * Naming convention:
 *   Main issue codes  → PP_<ABBR>          (e.g. PP_ADDICTION, PP_CAREER)
 *   Sub-issue codes   → <PARENT_ABBR>_<SUB_ABBR>  (e.g. ADD_ALCOHOL, CAR_GENERAL)
 *
 * Canonical UUIDs for main categories (stable across environments):
 *   PP_ADDICTION      00000000-0000-0000-0000-000000000301
 *   PP_CAREER         00000000-0000-0000-0000-000000000302
 *   PP_COUPLE_REL     00000000-0000-0000-0000-000000000303
 *   PP_EXPAT          00000000-0000-0000-0000-000000000304
 *   PP_FAMILY         00000000-0000-0000-0000-000000000305
 *   PP_PERSONAL_EMO   00000000-0000-0000-0000-000000000306
 *   PP_FINANCIAL      00000000-0000-0000-0000-000000000307
 *   PP_LEGAL          00000000-0000-0000-0000-000000000308
 *   PP_MGMT_CONSULT   00000000-0000-0000-0000-000000000309
 *   PP_WORK_REL       00000000-0000-0000-0000-000000000310
 *   PP_NO_SHOW        00000000-0000-0000-0000-000000000311
 *
 * Idempotent — uses ON CONFLICT (code) DO UPDATE for main categories.
 * Old placeholder categories (STRESS, FAMILY, SUBSTANCE, MENTAL, WORK, GRIEF,
 * FINANCIAL, LEGAL) are soft-deleted to preserve any existing FK references
 * from the cases table.
 */
export class SeedPresentingProblemCategories1774700000000 implements MigrationInterface {
  name = 'SeedPresentingProblemCategories1774700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Step 1: Soft-delete old placeholder categories ──────────────────────
    // Preserves FK integrity — any case rows pointing to these remain valid
    // (they will simply show as inactive/archived categories).
    await queryRunner.query(`
      UPDATE "problem_categories"
      SET "deleted_at" = now(), "is_active" = false
      WHERE "code" IN ('STRESS', 'FAMILY', 'SUBSTANCE', 'MENTAL', 'WORK', 'GRIEF', 'FINANCIAL', 'LEGAL')
        AND "deleted_at" IS NULL
    `);

    // ── Step 2: Upsert 11 main Primary Presenting Issue categories ──────────
    await queryRunner.query(`
      INSERT INTO "problem_categories"
        ("id", "name", "code", "description", "category_set_id", "type", "sequence", "is_active", "parent_category_id", "created_at", "updated_at")
      VALUES
        (
          '00000000-0000-0000-0000-000000000301',
          'Addiction Related Issue',
          'PP_ADDICTION',
          'Issues related to substance use, gambling, and other addictive behaviours.',
          '00000000-0000-0000-0000-000000000206',
          'personal',
          1, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000302',
          'Career Issue',
          'PP_CAREER',
          'Career development, resiliency, and work-transition concerns.',
          '00000000-0000-0000-0000-000000000202',
          'work',
          2, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000303',
          'Couple or Relationship Issue',
          'PP_COUPLE_REL',
          'Concerns related to couples, partnerships, intimacy, and relationship conflict.',
          '00000000-0000-0000-0000-000000000201',
          'partner',
          3, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000304',
          'Expat Issue',
          'PP_EXPAT',
          'Challenges faced by expatriates: culture shock, isolation, assignment fatigue.',
          '00000000-0000-0000-0000-000000000202',
          'work',
          4, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000305',
          'Family Issue',
          'PP_FAMILY',
          'Family dynamics, parenting, elder care, and domestic concerns.',
          '00000000-0000-0000-0000-000000000203',
          'family',
          5, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000306',
          'Personal or Emotional Issue',
          'PP_PERSONAL_EMO',
          'Mental health, emotional wellbeing, abuse recovery, grief, and personal stress.',
          '00000000-0000-0000-0000-000000000205',
          'personal',
          6, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000307',
          'Financial Issue',
          'PP_FINANCIAL',
          'Financial stress, debt, estate planning, and money-related concerns.',
          '00000000-0000-0000-0000-000000000204',
          'personal',
          7, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000308',
          'Legal Issue',
          'PP_LEGAL',
          'Legal concerns: custody, civil litigation, criminal law, and property matters.',
          '00000000-0000-0000-0000-000000000204',
          'personal',
          8, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000309',
          'Management Consultation Issue',
          'PP_MGMT_CONSULT',
          'Concerns raised via management consultation: conflict, performance, trauma.',
          '00000000-0000-0000-0000-000000000202',
          'work',
          9, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000310',
          'Work Related Issue',
          'PP_WORK_REL',
          'Workplace stress, performance, conflict, and harassment concerns.',
          '00000000-0000-0000-0000-000000000202',
          'work',
          10, true, NULL, now(), now()
        ),
        (
          '00000000-0000-0000-0000-000000000311',
          'No Show',
          'PP_NO_SHOW',
          'Case opened but client did not attend the scheduled session.',
          NULL,
          NULL,
          11, true, NULL, now(), now()
        )
      ON CONFLICT ("code") DO UPDATE SET
        "name"            = EXCLUDED."name",
        "description"     = EXCLUDED."description",
        "category_set_id" = EXCLUDED."category_set_id",
        "type"            = EXCLUDED."type",
        "sequence"        = EXCLUDED."sequence",
        "is_active"       = true,
        "deleted_at"      = NULL,
        "updated_at"      = now()
    `);

    // ── Step 3: Seed sub-issues (Primary Presenting Sub-Issues) ─────────────
    // Uses gen_random_uuid() — not canonical since sub-issues are numerous.
    // ON CONFLICT (code) DO NOTHING — idempotent, safe to re-run.

    await queryRunner.query(`
      INSERT INTO "problem_categories"
        ("id", "name", "code", "description", "category_set_id", "type", "sequence", "is_active", "parent_category_id", "created_at", "updated_at")
      VALUES

        -- Addiction Related Issue sub-issues
        (gen_random_uuid(), 'Addiction – Other',  'ADD_OTHER',    NULL, '00000000-0000-0000-0000-000000000206', 'personal', 1, true, '00000000-0000-0000-0000-000000000301', now(), now()),
        (gen_random_uuid(), 'Alcohol',             'ADD_ALCOHOL',  NULL, '00000000-0000-0000-0000-000000000206', 'personal', 2, true, '00000000-0000-0000-0000-000000000301', now(), now()),
        (gen_random_uuid(), 'Drug',                'ADD_DRUG',     NULL, '00000000-0000-0000-0000-000000000206', 'personal', 3, true, '00000000-0000-0000-0000-000000000301', now(), now()),
        (gen_random_uuid(), 'Gambling',            'ADD_GAMBLING', NULL, '00000000-0000-0000-0000-000000000206', 'personal', 4, true, '00000000-0000-0000-0000-000000000301', now(), now()),
        (gen_random_uuid(), 'Smoking',             'ADD_SMOKING',  NULL, '00000000-0000-0000-0000-000000000206', 'personal', 5, true, '00000000-0000-0000-0000-000000000301', now(), now()),

        -- Career Issue sub-issues
        (gen_random_uuid(), 'General',              'CAR_GENERAL',    NULL, '00000000-0000-0000-0000-000000000202', 'work', 1, true, '00000000-0000-0000-0000-000000000302', now(), now()),
        (gen_random_uuid(), 'Resiliency',           'CAR_RESILIENCY', NULL, '00000000-0000-0000-0000-000000000202', 'work', 2, true, '00000000-0000-0000-0000-000000000302', now(), now()),
        (gen_random_uuid(), 'Retirement Planning',  'CAR_RETIREMENT', NULL, '00000000-0000-0000-0000-000000000202', 'work', 3, true, '00000000-0000-0000-0000-000000000302', now(), now()),
        (gen_random_uuid(), 'Starting Out',         'CAR_START',      NULL, '00000000-0000-0000-0000-000000000202', 'work', 4, true, '00000000-0000-0000-0000-000000000302', now(), now()),

        -- Couple or Relationship Issue sub-issues
        (gen_random_uuid(), 'Communication or Conflict Resolution', 'CPL_COMM_CONFLICT', NULL, '00000000-0000-0000-0000-000000000201', 'partner', 1, true, '00000000-0000-0000-0000-000000000303', now(), now()),
        (gen_random_uuid(), 'Domestic Violence',                    'CPL_DOM_VIOLENCE',  NULL, '00000000-0000-0000-0000-000000000201', 'partner', 2, true, '00000000-0000-0000-0000-000000000303', now(), now()),
        (gen_random_uuid(), 'Family Planning – Couple',             'CPL_FAM_PLANNING',  NULL, '00000000-0000-0000-0000-000000000201', 'partner', 3, true, '00000000-0000-0000-0000-000000000303', now(), now()),
        (gen_random_uuid(), 'Intimacy Issues',                      'CPL_INTIMACY',      NULL, '00000000-0000-0000-0000-000000000201', 'partner', 4, true, '00000000-0000-0000-0000-000000000303', now(), now()),
        (gen_random_uuid(), 'Relationship – General',               'CPL_GENERAL',       NULL, '00000000-0000-0000-0000-000000000201', 'partner', 5, true, '00000000-0000-0000-0000-000000000303', now(), now()),
        (gen_random_uuid(), 'Relationship Breakdown',               'CPL_BREAKDOWN',     NULL, '00000000-0000-0000-0000-000000000201', 'partner', 6, true, '00000000-0000-0000-0000-000000000303', now(), now()),
        (gen_random_uuid(), 'Separation or Divorce – Couple',       'CPL_SEP_DIVORCE',   NULL, '00000000-0000-0000-0000-000000000201', 'partner', 7, true, '00000000-0000-0000-0000-000000000303', now(), now()),

        -- Expat Issue sub-issues
        (gen_random_uuid(), 'Assignment Fatigue',                     'EXP_ASSIGN_FATIGUE', NULL, '00000000-0000-0000-0000-000000000202', 'work', 1, true, '00000000-0000-0000-0000-000000000304', now(), now()),
        (gen_random_uuid(), 'Conflict – Host National or Management', 'EXP_HOST_CONFLICT',  NULL, '00000000-0000-0000-0000-000000000202', 'work', 2, true, '00000000-0000-0000-0000-000000000304', now(), now()),
        (gen_random_uuid(), 'Culture Shock or Adjustment',            'EXP_CULTURE_SHOCK',  NULL, '00000000-0000-0000-0000-000000000202', 'work', 3, true, '00000000-0000-0000-0000-000000000304', now(), now()),
        (gen_random_uuid(), 'Family Member Left Behind',              'EXP_FAM_LEFT_BHD',   NULL, '00000000-0000-0000-0000-000000000202', 'work', 4, true, '00000000-0000-0000-0000-000000000304', now(), now()),
        (gen_random_uuid(), 'Isolation',                              'EXP_ISOLATION',      NULL, '00000000-0000-0000-0000-000000000202', 'work', 5, true, '00000000-0000-0000-0000-000000000304', now(), now()),
        (gen_random_uuid(), 'Language Barrier',                       'EXP_LANG_BARRIER',   NULL, '00000000-0000-0000-0000-000000000202', 'work', 6, true, '00000000-0000-0000-0000-000000000304', now(), now()),
        (gen_random_uuid(), 'Problem Obtaining Prescription Drugs',   'EXP_RX_DRUGS',       NULL, '00000000-0000-0000-0000-000000000202', 'work', 7, true, '00000000-0000-0000-0000-000000000304', now(), now()),
        (gen_random_uuid(), 'Spouse Unable to Work',                  'EXP_SPOUSE_NO_WORK', NULL, '00000000-0000-0000-0000-000000000202', 'work', 8, true, '00000000-0000-0000-0000-000000000304', now(), now()),

        -- Family Issue sub-issues
        (gen_random_uuid(), 'Adolescent Behaviour',    'FAM_ADOLESCENT',  NULL, '00000000-0000-0000-0000-000000000203', 'family', 1, true, '00000000-0000-0000-0000-000000000305', now(), now()),
        (gen_random_uuid(), 'Blended Family',          'FAM_BLENDED',     NULL, '00000000-0000-0000-0000-000000000203', 'family', 2, true, '00000000-0000-0000-0000-000000000305', now(), now()),
        (gen_random_uuid(), 'Child Behaviour',         'FAM_CHILD_BEHAV', NULL, '00000000-0000-0000-0000-000000000203', 'family', 3, true, '00000000-0000-0000-0000-000000000305', now(), now()),
        (gen_random_uuid(), 'Communication',           'FAM_COMM',        NULL, '00000000-0000-0000-0000-000000000203', 'family', 4, true, '00000000-0000-0000-0000-000000000305', now(), now()),
        (gen_random_uuid(), 'Elder Related',           'FAM_ELDER',       NULL, '00000000-0000-0000-0000-000000000203', 'family', 5, true, '00000000-0000-0000-0000-000000000305', now(), now()),
        (gen_random_uuid(), 'Extended Family Relations','FAM_EXTENDED_REL',NULL, '00000000-0000-0000-0000-000000000203', 'family', 6, true, '00000000-0000-0000-0000-000000000305', now(), now()),
        (gen_random_uuid(), 'Family Planning – Family','FAM_PLANNING',    NULL, '00000000-0000-0000-0000-000000000203', 'family', 7, true, '00000000-0000-0000-0000-000000000305', now(), now()),
        (gen_random_uuid(), 'Parenting',               'FAM_PARENTING',   NULL, '00000000-0000-0000-0000-000000000203', 'family', 8, true, '00000000-0000-0000-0000-000000000305', now(), now()),

        -- Personal or Emotional Issue sub-issues
        (gen_random_uuid(), 'Abuse – Child',              'PER_ABUSE_CHILD',   NULL, '00000000-0000-0000-0000-000000000205', 'personal',  1, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Abuse – Childhood',          'PER_ABUSE_CHILDH',  NULL, '00000000-0000-0000-0000-000000000205', 'personal',  2, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Abuse – Domestic Violence',  'PER_ABUSE_DV',      NULL, '00000000-0000-0000-0000-000000000205', 'personal',  3, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Abuse – Elder',              'PER_ABUSE_ELDER',   NULL, '00000000-0000-0000-0000-000000000205', 'personal',  4, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Abuse – Emotional',          'PER_ABUSE_EMOT',    NULL, '00000000-0000-0000-0000-000000000205', 'personal',  5, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Abuse – Physical',           'PER_ABUSE_PHYS',    NULL, '00000000-0000-0000-0000-000000000205', 'personal',  6, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Abuse – Sexual',             'PER_ABUSE_SEXUAL',  NULL, '00000000-0000-0000-0000-000000000205', 'personal',  7, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Abuse – Verbal',             'PER_ABUSE_VERBAL',  NULL, '00000000-0000-0000-0000-000000000205', 'personal',  8, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Anger Issues',               'PER_ANGER',         NULL, '00000000-0000-0000-0000-000000000205', 'personal',  9, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Anxiety',                    'PER_ANXIETY',       NULL, '00000000-0000-0000-0000-000000000205', 'personal', 10, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Cross – Cultural Issues',    'PER_CROSS_CULT',    NULL, '00000000-0000-0000-0000-000000000205', 'personal', 11, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Depression',                 'PER_DEPRESSION',    NULL, '00000000-0000-0000-0000-000000000205', 'personal', 12, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Eating Disorder',            'PER_EATING_DIS',    NULL, '00000000-0000-0000-0000-000000000205', 'personal', 13, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Grief',                      'PER_GRIEF',         NULL, '00000000-0000-0000-0000-000000000205', 'personal', 14, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Life Stages',                'PER_LIFE_STAGES',   NULL, '00000000-0000-0000-0000-000000000205', 'personal', 15, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Mental Health Condition',    'PER_MENTAL_HEALTH', NULL, '00000000-0000-0000-0000-000000000205', 'personal', 16, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Other – Personal Issue',     'PER_OTHER',         NULL, '00000000-0000-0000-0000-000000000205', 'personal', 17, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Post Trauma',                'PER_POST_TRAUMA',   NULL, '00000000-0000-0000-0000-000000000205', 'personal', 18, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Repatriation Issues',        'PER_REPATRIATION',  NULL, '00000000-0000-0000-0000-000000000205', 'personal', 19, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Self Esteem',                'PER_SELF_ESTEEM',   NULL, '00000000-0000-0000-0000-000000000205', 'personal', 20, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Self Harm',                  'PER_SELF_HARM',     NULL, '00000000-0000-0000-0000-000000000207', 'personal', 21, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Sexuality',                  'PER_SEXUALITY',     NULL, '00000000-0000-0000-0000-000000000205', 'personal', 22, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Social Isolation',           'PER_SOCIAL_ISO',    NULL, '00000000-0000-0000-0000-000000000205', 'personal', 23, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Stress – Financial',         'PER_STRESS_FIN',    NULL, '00000000-0000-0000-0000-000000000205', 'personal', 24, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Stress – Legal',             'PER_STRESS_LEGAL',  NULL, '00000000-0000-0000-0000-000000000205', 'personal', 25, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Stress – Medical',           'PER_STRESS_MED',    NULL, '00000000-0000-0000-0000-000000000205', 'personal', 26, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Stress – Personal',          'PER_STRESS_PERS',   NULL, '00000000-0000-0000-0000-000000000205', 'personal', 27, true, '00000000-0000-0000-0000-000000000306', now(), now()),
        (gen_random_uuid(), 'Suicidal Risk',              'PER_SUICIDAL',      NULL, '00000000-0000-0000-0000-000000000207', 'personal', 28, true, '00000000-0000-0000-0000-000000000306', now(), now()),

        -- Financial Issue sub-issues
        (gen_random_uuid(), 'Bankruptcy',                         'FIN_BANKRUPTCY',    NULL, '00000000-0000-0000-0000-000000000204', 'personal',  1, true, '00000000-0000-0000-0000-000000000307', now(), now()),
        (gen_random_uuid(), 'Debt or Credit',                     'FIN_DEBT_CREDIT',   NULL, '00000000-0000-0000-0000-000000000204', 'personal',  2, true, '00000000-0000-0000-0000-000000000307', now(), now()),
        (gen_random_uuid(), 'Divorce',                            'FIN_DIVORCE',       NULL, '00000000-0000-0000-0000-000000000204', 'personal',  3, true, '00000000-0000-0000-0000-000000000307', now(), now()),
        (gen_random_uuid(), 'Employment Transition',              'FIN_EMPLOY_TRANS',  NULL, '00000000-0000-0000-0000-000000000204', 'personal',  4, true, '00000000-0000-0000-0000-000000000307', now(), now()),
        (gen_random_uuid(), 'Estate – Financial',                 'FIN_ESTATE',        NULL, '00000000-0000-0000-0000-000000000204', 'personal',  5, true, '00000000-0000-0000-0000-000000000307', now(), now()),
        (gen_random_uuid(), 'Insurance',                          'FIN_INSURANCE',     NULL, '00000000-0000-0000-0000-000000000204', 'personal',  6, true, '00000000-0000-0000-0000-000000000307', now(), now()),
        (gen_random_uuid(), 'Investment Planning',                'FIN_INVESTMENT',    NULL, '00000000-0000-0000-0000-000000000204', 'personal',  7, true, '00000000-0000-0000-0000-000000000307', now(), now()),
        (gen_random_uuid(), 'Real Estate or Mortgages – Financial','FIN_REAL_ESTATE',  NULL, '00000000-0000-0000-0000-000000000204', 'personal',  8, true, '00000000-0000-0000-0000-000000000307', now(), now()),
        (gen_random_uuid(), 'Retirement',                         'FIN_RETIREMENT',    NULL, '00000000-0000-0000-0000-000000000204', 'personal',  9, true, '00000000-0000-0000-0000-000000000307', now(), now()),
        (gen_random_uuid(), 'Taxes',                              'FIN_TAXES',         NULL, '00000000-0000-0000-0000-000000000204', 'personal', 10, true, '00000000-0000-0000-0000-000000000307', now(), now()),

        -- Legal Issue sub-issues
        (gen_random_uuid(), 'Child Custody',               'LEG_CHILD_CUSTODY', NULL, '00000000-0000-0000-0000-000000000204', 'personal', 1, true, '00000000-0000-0000-0000-000000000308', now(), now()),
        (gen_random_uuid(), 'Child Support',               'LEG_CHILD_SUPPORT', NULL, '00000000-0000-0000-0000-000000000204', 'personal', 2, true, '00000000-0000-0000-0000-000000000308', now(), now()),
        (gen_random_uuid(), 'Civil Litigation',            'LEG_CIVIL_LIT',     NULL, '00000000-0000-0000-0000-000000000204', 'personal', 3, true, '00000000-0000-0000-0000-000000000308', now(), now()),
        (gen_random_uuid(), 'Criminal Law',                'LEG_CRIMINAL',      NULL, '00000000-0000-0000-0000-000000000204', 'personal', 4, true, '00000000-0000-0000-0000-000000000308', now(), now()),
        (gen_random_uuid(), 'Landlord – Tenant',           'LEG_LANDLORD_TEN',  NULL, '00000000-0000-0000-0000-000000000204', 'personal', 5, true, '00000000-0000-0000-0000-000000000308', now(), now()),
        (gen_random_uuid(), 'Property Law',                'LEG_PROPERTY',      NULL, '00000000-0000-0000-0000-000000000204', 'personal', 6, true, '00000000-0000-0000-0000-000000000308', now(), now()),
        (gen_random_uuid(), 'Real Estate – Legal',         'LEG_REAL_ESTATE',   NULL, '00000000-0000-0000-0000-000000000204', 'personal', 7, true, '00000000-0000-0000-0000-000000000308', now(), now()),
        (gen_random_uuid(), 'Separation or Divorce – Legal','LEG_SEP_DIVORCE',  NULL, '00000000-0000-0000-0000-000000000204', 'personal', 8, true, '00000000-0000-0000-0000-000000000308', now(), now()),
        (gen_random_uuid(), 'Will or Estates – Legal',     'LEG_WILL_ESTATES',  NULL, '00000000-0000-0000-0000-000000000204', 'personal', 9, true, '00000000-0000-0000-0000-000000000308', now(), now()),

        -- Management Consultation Issue sub-issues
        (gen_random_uuid(), 'Addiction Related',                    'MCO_ADDICTION',    NULL, '00000000-0000-0000-0000-000000000202', 'work', 1, true, '00000000-0000-0000-0000-000000000309', now(), now()),
        (gen_random_uuid(), 'Harm to Others',                       'MCO_HARM_OTHERS',  NULL, '00000000-0000-0000-0000-000000000207', 'work', 2, true, '00000000-0000-0000-0000-000000000309', now(), now()),
        (gen_random_uuid(), 'Individuals in Conflict',              'MCO_CONFLICT',     NULL, '00000000-0000-0000-0000-000000000202', 'work', 3, true, '00000000-0000-0000-0000-000000000309', now(), now()),
        (gen_random_uuid(), 'Manager or Employee in Conflict',      'MCO_MGR_EMP_CONF', NULL, '00000000-0000-0000-0000-000000000202', 'work', 4, true, '00000000-0000-0000-0000-000000000309', now(), now()),
        (gen_random_uuid(), 'Other – Management Consultation Issue','MCO_OTHER',        NULL, '00000000-0000-0000-0000-000000000202', 'work', 5, true, '00000000-0000-0000-0000-000000000309', now(), now()),
        (gen_random_uuid(), 'Performance Issues',                   'MCO_PERFORMANCE',  NULL, '00000000-0000-0000-0000-000000000202', 'work', 6, true, '00000000-0000-0000-0000-000000000309', now(), now()),
        (gen_random_uuid(), 'Safety Sensitive Harm to Self',        'MCO_SAFETY_HARM',  NULL, '00000000-0000-0000-0000-000000000207', 'work', 7, true, '00000000-0000-0000-0000-000000000309', now(), now()),
        (gen_random_uuid(), 'Trauma',                               'MCO_TRAUMA',       NULL, '00000000-0000-0000-0000-000000000202', 'work', 8, true, '00000000-0000-0000-0000-000000000309', now(), now()),

        -- Work Related Issue sub-issues
        (gen_random_uuid(), 'Work Performance',                'WRK_PERFORMANCE',  NULL, '00000000-0000-0000-0000-000000000202', 'work', 1, true, '00000000-0000-0000-0000-000000000310', now(), now()),
        (gen_random_uuid(), 'Work Relationships or Conflict',  'WRK_RELATIONSHIPS', NULL, '00000000-0000-0000-0000-000000000202', 'work', 2, true, '00000000-0000-0000-0000-000000000310', now(), now()),
        (gen_random_uuid(), 'Workplace Stress',                'WRK_STRESS',        NULL, '00000000-0000-0000-0000-000000000202', 'work', 3, true, '00000000-0000-0000-0000-000000000310', now(), now()),
        (gen_random_uuid(), 'Workplace Violence or Harassment', 'WRK_VIOLENCE',     NULL, '00000000-0000-0000-0000-000000000202', 'work', 4, true, '00000000-0000-0000-0000-000000000310', now(), now()),

        -- No Show sub-issues
        (gen_random_uuid(), 'Unspecified', 'NSH_UNSPECIFIED', NULL, NULL, NULL, 1, true, '00000000-0000-0000-0000-000000000311', now(), now())

      ON CONFLICT ("code") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Remove all sub-issues seeded by this migration
    await queryRunner.query(`
      DELETE FROM "problem_categories"
      WHERE "code" IN (
        'ADD_OTHER','ADD_ALCOHOL','ADD_DRUG','ADD_GAMBLING','ADD_SMOKING',
        'CAR_GENERAL','CAR_RESILIENCY','CAR_RETIREMENT','CAR_START',
        'CPL_COMM_CONFLICT','CPL_DOM_VIOLENCE','CPL_FAM_PLANNING','CPL_INTIMACY','CPL_GENERAL','CPL_BREAKDOWN','CPL_SEP_DIVORCE',
        'EXP_ASSIGN_FATIGUE','EXP_HOST_CONFLICT','EXP_CULTURE_SHOCK','EXP_FAM_LEFT_BHD','EXP_ISOLATION','EXP_LANG_BARRIER','EXP_RX_DRUGS','EXP_SPOUSE_NO_WORK',
        'FAM_ADOLESCENT','FAM_BLENDED','FAM_CHILD_BEHAV','FAM_COMM','FAM_ELDER','FAM_EXTENDED_REL','FAM_PLANNING','FAM_PARENTING',
        'PER_ABUSE_CHILD','PER_ABUSE_CHILDH','PER_ABUSE_DV','PER_ABUSE_ELDER','PER_ABUSE_EMOT','PER_ABUSE_PHYS','PER_ABUSE_SEXUAL','PER_ABUSE_VERBAL',
        'PER_ANGER','PER_ANXIETY','PER_CROSS_CULT','PER_DEPRESSION','PER_EATING_DIS','PER_GRIEF','PER_LIFE_STAGES','PER_MENTAL_HEALTH',
        'PER_OTHER','PER_POST_TRAUMA','PER_REPATRIATION','PER_SELF_ESTEEM','PER_SELF_HARM','PER_SEXUALITY','PER_SOCIAL_ISO',
        'PER_STRESS_FIN','PER_STRESS_LEGAL','PER_STRESS_MED','PER_STRESS_PERS','PER_SUICIDAL',
        'FIN_BANKRUPTCY','FIN_DEBT_CREDIT','FIN_DIVORCE','FIN_EMPLOY_TRANS','FIN_ESTATE','FIN_INSURANCE','FIN_INVESTMENT','FIN_REAL_ESTATE','FIN_RETIREMENT','FIN_TAXES',
        'LEG_CHILD_CUSTODY','LEG_CHILD_SUPPORT','LEG_CIVIL_LIT','LEG_CRIMINAL','LEG_LANDLORD_TEN','LEG_PROPERTY','LEG_REAL_ESTATE','LEG_SEP_DIVORCE','LEG_WILL_ESTATES',
        'MCO_ADDICTION','MCO_HARM_OTHERS','MCO_CONFLICT','MCO_MGR_EMP_CONF','MCO_OTHER','MCO_PERFORMANCE','MCO_SAFETY_HARM','MCO_TRAUMA',
        'WRK_PERFORMANCE','WRK_RELATIONSHIPS','WRK_STRESS','WRK_VIOLENCE',
        'NSH_UNSPECIFIED'
      )
    `);

    // Step 2: Remove main PP categories
    await queryRunner.query(`
      DELETE FROM "problem_categories"
      WHERE "code" IN (
        'PP_ADDICTION','PP_CAREER','PP_COUPLE_REL','PP_EXPAT','PP_FAMILY',
        'PP_PERSONAL_EMO','PP_FINANCIAL','PP_LEGAL','PP_MGMT_CONSULT','PP_WORK_REL','PP_NO_SHOW'
      )
    `);

    // Step 3: Restore old placeholder categories
    await queryRunner.query(`
      UPDATE "problem_categories"
      SET "deleted_at" = NULL, "is_active" = true
      WHERE "code" IN ('STRESS', 'FAMILY', 'SUBSTANCE', 'MENTAL', 'WORK', 'GRIEF', 'FINANCIAL', 'LEGAL')
    `);
  }
}
