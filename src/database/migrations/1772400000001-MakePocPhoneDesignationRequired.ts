import { MigrationInterface, QueryRunner } from 'typeorm';

export class MakePocPhoneDesignationRequired1772400000001 implements MigrationInterface {
  name = 'MakePocPhoneDesignationRequired1772400000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Backfill any NULL values before adding NOT NULL constraint
    // Team should review these records post-migration and update with real values
    await queryRunner.query(`UPDATE "account_pocs" SET "phone" = 'TBD' WHERE "phone" IS NULL`);
    await queryRunner.query(
      `UPDATE "account_pocs" SET "designation" = 'TBD' WHERE "designation" IS NULL`,
    );

    await queryRunner.query(`ALTER TABLE "account_pocs" ALTER COLUMN "phone" SET NOT NULL`);
    await queryRunner.query(`ALTER TABLE "account_pocs" ALTER COLUMN "designation" SET NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "account_pocs" ALTER COLUMN "designation" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "account_pocs" ALTER COLUMN "phone" DROP NOT NULL`);
  }
}
