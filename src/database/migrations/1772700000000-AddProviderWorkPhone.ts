import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProviderWorkPhone1772700000000 implements MigrationInterface {
  name = 'AddProviderWorkPhone1772700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "work_phone" VARCHAR(50) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "work_phone"`);
  }
}
