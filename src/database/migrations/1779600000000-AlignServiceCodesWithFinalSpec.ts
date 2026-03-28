import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Aligns the `service_codes` table with the final Reference Tables spec.
 *
 * Changes:
 *  1. Adds `include_in_utilization` and `include_in_program_rate` boolean columns
 *  2. Renames 7 service codes to match final spec labels
 *  3. Fixes category for 2 codes (individual → organizational)
 *  4. Deactivates 5 codes not in the final spec
 *  5. Sets utilization/program-rate flags per the spec
 */
export class AlignServiceCodesWithFinalSpec1779600000000 implements MigrationInterface {
  name = 'AlignServiceCodesWithFinalSpec1779600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Step 1: Add new columns ─────────────────────────────────────────────
    await queryRunner.query(`
      ALTER TABLE "service_codes"
      ADD COLUMN "include_in_utilization" BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN "include_in_program_rate" BOOLEAN NOT NULL DEFAULT false
    `);

    // ── Step 2: Rename service codes to match final spec ────────────────────
    const renames: Array<[string, string]> = [
      ['CRISIS', 'Hotline - Crisis Call'],
      ['CONSULT', 'Management Consultation'],
      ['GROUP', 'Group Session'],
      ['LEARNING', 'Learning Session'],
      ['TRAINING', 'Workplace Wellbeing Training'],
      ['MH_POLICY', 'Mental Health Policy Review and Consultation'],
      ['PROMO', 'Promotional Activity Assistance'],
    ];

    for (const [code, newName] of renames) {
      await queryRunner.query(
        `UPDATE "service_codes" SET "name" = $1, "updated_at" = now() WHERE "code" = $2`,
        [newName, code],
      );
    }

    // ── Step 3: Fix categories (individual → organizational) ────────────────
    await queryRunner.query(`
      UPDATE "service_codes"
      SET "category" = 'organizational', "updated_at" = now()
      WHERE "code" IN ('GROUP', 'MGMT_REFERRAL')
        AND "category" = 'individual'
    `);

    // ── Step 4: Deactivate 5 codes not in the final spec ────────────────────
    await queryRunner.query(`
      UPDATE "service_codes"
      SET "is_active" = false, "updated_at" = now()
      WHERE "code" IN ('ASSESS', 'INFO_CALL', 'MH_CONSULT', 'SUPERVISOR_REFERRAL', 'MH_SURVEY')
    `);

    // ── Step 5: Set utilization & program-rate flags ────────────────────────
    // Individual services: include in both utilization and program rate
    await queryRunner.query(`
      UPDATE "service_codes"
      SET "include_in_utilization" = true,
          "include_in_program_rate" = true,
          "updated_at" = now()
      WHERE "code" IN ('CRISIS', 'COUNSEL', 'RELATIONSHIP', 'FINANCIAL_CONSULT', 'LEGAL_CONSULT')
    `);

    // Organizational services: include in program rate only (not utilization)
    await queryRunner.query(`
      UPDATE "service_codes"
      SET "include_in_utilization" = false,
          "include_in_program_rate" = true,
          "updated_at" = now()
      WHERE "code" IN ('CONSULT', 'GROUP', 'LEARNING', 'TRAINING', 'MH_POLICY', 'PROMO', 'MGMT_REFERRAL', 'CLIENT_MEETING', 'ORIENTATION')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Reactivate deactivated codes
    await queryRunner.query(`
      UPDATE "service_codes"
      SET "is_active" = true, "updated_at" = now()
      WHERE "code" IN ('ASSESS', 'INFO_CALL', 'MH_CONSULT', 'SUPERVISOR_REFERRAL', 'MH_SURVEY')
    `);

    // Restore original categories
    await queryRunner.query(`
      UPDATE "service_codes"
      SET "category" = 'individual', "updated_at" = now()
      WHERE "code" IN ('GROUP', 'MGMT_REFERRAL')
    `);

    // Restore original names
    await queryRunner.query(
      `UPDATE "service_codes" SET "name" = 'Crisis Intervention' WHERE "code" = 'CRISIS'`,
    );
    await queryRunner.query(
      `UPDATE "service_codes" SET "name" = 'Managerial Consultation' WHERE "code" = 'CONSULT'`,
    );
    await queryRunner.query(
      `UPDATE "service_codes" SET "name" = 'Group Therapy' WHERE "code" = 'GROUP'`,
    );
    await queryRunner.query(
      `UPDATE "service_codes" SET "name" = 'Learning & Development' WHERE "code" = 'LEARNING'`,
    );
    await queryRunner.query(
      `UPDATE "service_codes" SET "name" = 'Psychoeducation' WHERE "code" = 'TRAINING'`,
    );
    await queryRunner.query(
      `UPDATE "service_codes" SET "name" = 'Mental Health Policy Development' WHERE "code" = 'MH_POLICY'`,
    );
    await queryRunner.query(
      `UPDATE "service_codes" SET "name" = 'Promotional Activity' WHERE "code" = 'PROMO'`,
    );

    // Drop columns
    await queryRunner.query(`
      ALTER TABLE "service_codes"
      DROP COLUMN IF EXISTS "include_in_utilization",
      DROP COLUMN IF EXISTS "include_in_program_rate"
    `);
  }
}
