import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIsHrPocToUsers1773900000000 implements MigrationInterface {
  name = 'AddIsHrPocToUsers1773900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_hr_poc" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_users_is_hr_poc" ON "users" ("is_hr_poc") WHERE "is_hr_poc" = true AND "deleted_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_users_is_hr_poc"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "is_hr_poc"`);
  }
}
