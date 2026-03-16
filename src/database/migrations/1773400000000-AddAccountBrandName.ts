import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAccountBrandName1773400000000 implements MigrationInterface {
  name = 'AddAccountBrandName1773400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "accounts"
        ADD COLUMN IF NOT EXISTS "brand_name" varchar(255) DEFAULT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN IF EXISTS "brand_name"`);
  }
}
