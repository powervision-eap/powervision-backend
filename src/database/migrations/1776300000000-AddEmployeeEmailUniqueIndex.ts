import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds a partial unique index on employees.email to prevent duplicate email
 * registrations while correctly handling NULL values (PostgreSQL allows multiple
 * NULLs in a plain UNIQUE constraint, so a partial index is required).
 *
 * Index: employees_email_unique_partial
 * Condition: WHERE email IS NOT NULL AND deleted_at IS NULL
 *
 * Pre-migration check: queries for existing duplicate emails and raises an
 * error before attempting index creation so CI does not silently fail on
 * dirty data.
 */
export class AddEmployeeEmailUniqueIndex1776300000000 implements MigrationInterface {
  name = 'AddEmployeeEmailUniqueIndex1776300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Pre-check: abort if duplicate non-null active emails already exist
    const duplicates = (await queryRunner.query(`
      SELECT email, COUNT(*) AS cnt
      FROM employees
      WHERE email IS NOT NULL
        AND deleted_at IS NULL
      GROUP BY email
      HAVING COUNT(*) > 1
    `)) as Array<{ email: string; cnt: string }>;

    if (duplicates.length > 0) {
      const dupeList = duplicates.map((r) => r.email).join(', ');
      throw new Error(
        `Cannot create employee email unique index: duplicate active emails found — ${dupeList}. ` +
          'Resolve duplicates before running this migration.',
      );
    }

    await queryRunner.query(`
      CREATE UNIQUE INDEX "employees_email_unique_partial"
      ON "employees" ("email")
      WHERE "email" IS NOT NULL AND "deleted_at" IS NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "employees_email_unique_partial"`);
  }
}
