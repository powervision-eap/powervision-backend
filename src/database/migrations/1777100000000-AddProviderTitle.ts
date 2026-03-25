import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProviderTitle1777100000000 implements MigrationInterface {
  name = 'AddProviderTitle1777100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "title" VARCHAR(20) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "title"`);
  }
}
