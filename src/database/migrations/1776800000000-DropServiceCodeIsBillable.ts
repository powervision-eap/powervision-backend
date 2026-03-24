import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropServiceCodeIsBillable1776800000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "service_codes" DROP COLUMN IF EXISTS "is_billable"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "service_codes" ADD COLUMN "is_billable" boolean NOT NULL DEFAULT true`,
    );
  }
}
