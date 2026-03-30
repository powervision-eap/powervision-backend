import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEmployeeOrgFields1776500000000 implements MigrationInterface {
  name = 'AddEmployeeOrgFields1776500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "employees" ADD COLUMN "division" VARCHAR(100) NULL`);
    await queryRunner.query(`ALTER TABLE "employees" ADD COLUMN "business_unit" VARCHAR(100) NULL`);
    await queryRunner.query(`ALTER TABLE "employees" ADD COLUMN "entity" VARCHAR(100) NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "employees" DROP COLUMN IF EXISTS "entity"`);
    await queryRunner.query(`ALTER TABLE "employees" DROP COLUMN IF EXISTS "business_unit"`);
    await queryRunner.query(`ALTER TABLE "employees" DROP COLUMN IF EXISTS "division"`);
  }
}
