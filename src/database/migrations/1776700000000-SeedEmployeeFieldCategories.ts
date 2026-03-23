import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds inactive category-marker rows for the five employee organisational fields.
 *
 * These markers are global (account_id IS NULL) and inactive (is_active = false) so they:
 * - NEVER appear in form dropdowns (active items only)
 * - CANNOT be deleted (is_system = true)
 * - Tell the admin UI / Custom Fields tab which categories are available for per-account values
 *
 * Real department / division / etc. values are account-scoped and added by admins
 * via the Custom Fields tab on each account detail page.
 */
export class SeedEmployeeFieldCategories1776700000000 implements MigrationInterface {
  name = 'SeedEmployeeFieldCategories1776700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const categories = [
      { category: 'employee_department', label: 'Employee Department' },
      { category: 'employee_division', label: 'Employee Division' },
      { category: 'employee_work_location', label: 'Employee Work Location' },
      { category: 'employee_business_unit', label: 'Employee Business Unit' },
      { category: 'employee_entity', label: 'Employee Entity' },
    ];

    for (const { category, label } of categories) {
      // Use INSERT ... ON CONFLICT DO NOTHING so re-running is idempotent
      await queryRunner.query(
        `INSERT INTO "reference_items"
           ("category", "value", "label", "is_active", "is_system", "sort_order", "account_id")
         VALUES ($1, '_category_marker', $2, false, true, 0, NULL)
         ON CONFLICT DO NOTHING`,
        [category, label],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const categories = [
      'employee_department',
      'employee_division',
      'employee_work_location',
      'employee_business_unit',
      'employee_entity',
    ];
    for (const category of categories) {
      await queryRunner.query(
        `DELETE FROM "reference_items"
          WHERE "category" = $1
            AND "value" = '_category_marker'
            AND "account_id" IS NULL`,
        [category],
      );
    }
  }
}
