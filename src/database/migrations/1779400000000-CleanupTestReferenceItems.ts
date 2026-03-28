import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * UAT cleanup — removes test/junk reference items that are not part of
 * any reference table spec and are not used by any code path.
 *
 * Removed:
 *  - trigger_issue category (single test row)
 *  - employee_department test entries ("dfgdfg", "testt") created during UAT
 */
export class CleanupTestReferenceItems1779400000000 implements MigrationInterface {
  name = 'CleanupTestReferenceItems1779400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Remove entire trigger_issue category (junk test data)
    await queryRunner.query(`
      DELETE FROM "reference_items"
      WHERE "category" = 'trigger_issue'
    `);

    // Remove UAT test entries from employee_department
    // Keep only the _category_marker row (system marker)
    await queryRunner.query(`
      DELETE FROM "reference_items"
      WHERE "category" = 'employee_department'
        AND "value" != '_category_marker'
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Not reversible — test data should not be restored
  }
}
