import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * UAT cleanup — soft-deletes the 5 deactivated service codes that are not
 * in the final Reference Tables spec. Removes them from the Service Types
 * admin page entirely.
 */
export class CleanupOldServiceCodes1779800000000 implements MigrationInterface {
  name = 'CleanupOldServiceCodes1779800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "service_codes"
      SET "deleted_at" = now()
      WHERE "code" IN ('ASSESS', 'INFO_CALL', 'MH_CONSULT', 'SUPERVISOR_REFERRAL', 'MH_SURVEY')
        AND "is_active" = false
        AND "deleted_at" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "service_codes"
      SET "deleted_at" = NULL
      WHERE "code" IN ('ASSESS', 'INFO_CALL', 'MH_CONSULT', 'SUPERVISOR_REFERRAL', 'MH_SURVEY')
    `);
  }
}
