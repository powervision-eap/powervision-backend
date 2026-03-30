import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Removes category_set assignments from problem_categories.
 *
 * The final Reference Tables spec defines presenting problems as a flat
 * parent-child hierarchy (Sub-Issue → Presenting Issue) with no additional
 * category grouping. The category_sets (Substance Abuse, Work-Related,
 * Personal, Family, Legal & Financial, Health & Wellness, Crisis) were an
 * internal classification not in the spec.
 *
 * This migration nulls out category_set_id on all problem_categories
 * and also nulls out the `type` column which was tied to the same grouping.
 */
export class RemoveCategorySetFromProblemCategories1779900000000 implements MigrationInterface {
  name = 'RemoveCategorySetFromProblemCategories1779900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Null out category_set_id on all problem_categories
    await queryRunner.query(`
      UPDATE "problem_categories"
      SET "category_set_id" = NULL, "type" = NULL, "updated_at" = now()
      WHERE "category_set_id" IS NOT NULL OR "type" IS NOT NULL
    `);

    // Soft-delete all category_sets (they're no longer referenced)
    await queryRunner.query(`
      UPDATE "category_sets"
      SET "is_active" = false, "deleted_at" = now()
      WHERE "deleted_at" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restore category_sets
    await queryRunner.query(`
      UPDATE "category_sets"
      SET "is_active" = true, "deleted_at" = NULL
      WHERE "deleted_at" IS NOT NULL
    `);

    // Restore original category_set_id assignments
    await queryRunner.query(
      `UPDATE "problem_categories" SET "category_set_id" = '00000000-0000-0000-0000-000000000206', "type" = 'personal'  WHERE "code" = 'PP_ADDICTION'`,
    );
    await queryRunner.query(
      `UPDATE "problem_categories" SET "category_set_id" = '00000000-0000-0000-0000-000000000202', "type" = 'work'      WHERE "code" = 'PP_CAREER'`,
    );
    await queryRunner.query(
      `UPDATE "problem_categories" SET "category_set_id" = '00000000-0000-0000-0000-000000000201', "type" = 'partner'   WHERE "code" = 'PP_COUPLE_REL'`,
    );
    await queryRunner.query(
      `UPDATE "problem_categories" SET "category_set_id" = '00000000-0000-0000-0000-000000000202', "type" = 'work'      WHERE "code" = 'PP_EXPAT'`,
    );
    await queryRunner.query(
      `UPDATE "problem_categories" SET "category_set_id" = '00000000-0000-0000-0000-000000000203', "type" = 'family'    WHERE "code" = 'PP_FAMILY'`,
    );
    await queryRunner.query(
      `UPDATE "problem_categories" SET "category_set_id" = '00000000-0000-0000-0000-000000000205', "type" = 'personal'  WHERE "code" = 'PP_PERSONAL_EMO'`,
    );
    await queryRunner.query(
      `UPDATE "problem_categories" SET "category_set_id" = '00000000-0000-0000-0000-000000000204', "type" = 'personal'  WHERE "code" = 'PP_FINANCIAL'`,
    );
    await queryRunner.query(
      `UPDATE "problem_categories" SET "category_set_id" = '00000000-0000-0000-0000-000000000204', "type" = 'personal'  WHERE "code" = 'PP_LEGAL'`,
    );
    await queryRunner.query(
      `UPDATE "problem_categories" SET "category_set_id" = '00000000-0000-0000-0000-000000000202', "type" = 'work'      WHERE "code" = 'PP_WORK_REL'`,
    );
  }
}
