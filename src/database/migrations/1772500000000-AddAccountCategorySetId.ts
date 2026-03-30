import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAccountCategorySetId1772500000000 implements MigrationInterface {
  name = 'AddAccountCategorySetId1772500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "category_set_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN IF EXISTS "category_set_id"`);
  }
}
