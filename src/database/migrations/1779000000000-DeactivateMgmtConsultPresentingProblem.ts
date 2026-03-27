import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Soft-deletes the PP_MGMT_CONSULT main presenting problem category and all
 * MCO_* sub-issues from `problem_categories`.
 *
 * Management consultation presenting problems are now captured through the
 * `management_consultation` service type rather than a standalone presenting
 * problem tree.  Soft-delete (deleted_at + is_active = false) preserves FK
 * integrity on any existing case rows that reference these codes.
 */
export class DeactivateMgmtConsultPresentingProblem1779000000000 implements MigrationInterface {
  name = 'DeactivateMgmtConsultPresentingProblem1779000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "problem_categories"
      SET "is_active" = false, "deleted_at" = now()
      WHERE "code" IN (
        'PP_MGMT_CONSULT',
        'MCO_ADDICTION', 'MCO_HARM_OTHERS', 'MCO_CONFLICT', 'MCO_MGR_EMP_CONF',
        'MCO_OTHER', 'MCO_PERFORMANCE', 'MCO_SAFETY_HARM', 'MCO_TRAUMA'
      )
      AND "deleted_at" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "problem_categories"
      SET "is_active" = true, "deleted_at" = NULL
      WHERE "code" IN (
        'PP_MGMT_CONSULT',
        'MCO_ADDICTION', 'MCO_HARM_OTHERS', 'MCO_CONFLICT', 'MCO_MGR_EMP_CONF',
        'MCO_OTHER', 'MCO_PERFORMANCE', 'MCO_SAFETY_HARM', 'MCO_TRAUMA'
      )
    `);
  }
}
