import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserIdToAccountPocs1776100000000 implements MigrationInterface {
  name = 'AddUserIdToAccountPocs1776100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "account_pocs" ADD COLUMN "user_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "account_pocs" ADD CONSTRAINT "FK_account_pocs_user_id" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_account_pocs_user_id" ON "account_pocs" ("user_id") WHERE "user_id" IS NOT NULL AND "deleted_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_account_pocs_user_id"`);
    await queryRunner.query(
      `ALTER TABLE "account_pocs" DROP CONSTRAINT IF EXISTS "FK_account_pocs_user_id"`,
    );
    await queryRunner.query(`ALTER TABLE "account_pocs" DROP COLUMN IF EXISTS "user_id"`);
  }
}
