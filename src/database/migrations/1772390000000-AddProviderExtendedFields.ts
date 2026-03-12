import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProviderExtendedFields1772390000000 implements MigrationInterface {
  name = 'AddProviderExtendedFields1772390000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Provider workforce / HR fields
    await queryRunner.query(
      `ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "personnel_id" varchar(50)`,
    );
    await queryRunner.query(`ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "team" varchar(100)`);
    await queryRunner.query(`ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "activities" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "service_types" jsonb`,
    );
    await queryRunner.query(`ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "start_date" date`);
    await queryRunner.query(`ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "end_date" date`);
    // provider_status replaces the boolean is_active for richer lifecycle management
    await queryRunner.query(
      `ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "provider_status" varchar(20) NOT NULL DEFAULT 'active'`,
    );

    // Unique constraint on personnel_id (allow NULLs — multiple providers may have no ID yet)
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_providers_personnel_id"
       ON "providers" ("personnel_id")
       WHERE "personnel_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_providers_personnel_id"`);
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "provider_status"`);
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "end_date"`);
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "start_date"`);
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "service_types"`);
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "activities"`);
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "team"`);
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "personnel_id"`);
  }
}
