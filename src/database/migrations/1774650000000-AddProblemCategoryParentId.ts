import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProblemCategoryParentId1774650000000 implements MigrationInterface {
  name = 'AddProblemCategoryParentId1774650000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "problem_categories" ADD COLUMN IF NOT EXISTS "parent_category_id" uuid NULL`,
    );
    // NOT VALID is intentional: it skips the full table scan on existing rows,
    // avoiding an access exclusive lock on problem_categories during the migration.
    // Trade-off: existing rows with stale/orphan parent_category_id values will
    // silently bypass the FK check until the constraint is validated.
    // In dev this is safe — seed data uses canonical UUIDs with no orphans.
    //
    // TECH DEBT: A follow-up migration should run:
    //   ALTER TABLE "problem_categories" VALIDATE CONSTRAINT "FK_problem_categories_parent";
    // This must be done before this migration is promoted to production, or orphan
    // rows will be permanently invisible to FK enforcement.
    // Tracked: https://linear.app/powervisioneap (add ticket before prod deploy)
    await queryRunner.query(`
      ALTER TABLE "problem_categories"
        ADD CONSTRAINT "FK_problem_categories_parent"
        FOREIGN KEY ("parent_category_id")
        REFERENCES "problem_categories" ("id")
        ON DELETE SET NULL
        NOT VALID
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "problem_categories" DROP CONSTRAINT IF EXISTS "FK_problem_categories_parent"`,
    );
    await queryRunner.query(
      `ALTER TABLE "problem_categories" DROP COLUMN IF EXISTS "parent_category_id"`,
    );
  }
}
