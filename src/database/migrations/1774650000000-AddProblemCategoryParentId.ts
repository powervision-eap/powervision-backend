import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProblemCategoryParentId1774650000000 implements MigrationInterface {
  name = 'AddProblemCategoryParentId1774650000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "problem_categories" ADD COLUMN IF NOT EXISTS "parent_category_id" uuid NULL`,
    );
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
