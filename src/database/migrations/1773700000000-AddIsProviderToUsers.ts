import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIsProviderToUsers1773700000000 implements MigrationInterface {
  name = 'AddIsProviderToUsers1773700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_provider" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_users_is_provider" ON "users" ("is_provider") WHERE "is_provider" = true AND "deleted_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_users_is_provider"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "is_provider"`);
  }
}
