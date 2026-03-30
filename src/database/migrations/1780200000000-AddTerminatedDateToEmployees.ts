import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTerminatedDateToEmployees1780200000000 implements MigrationInterface {
  name = 'AddTerminatedDateToEmployees1780200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "employees" ADD COLUMN "terminated_date" date`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "employees" DROP COLUMN "terminated_date"`);
  }
}
