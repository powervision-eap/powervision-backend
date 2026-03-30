import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropIsRestricted1778000000000 implements MigrationInterface {
  name = 'DropIsRestricted1778000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Remove the is_restricted column from role_permissions.
    // This flag was never enforced at the service/repository layer — no module
    // implemented ownership filtering — and the "Own only" checkbox was removed
    // from the Role Management UI (TC-7.2). Dropping the column cleanly removes
    // the dead code path and aligns the schema with what the application actually does.
    await queryRunner.query(`
      ALTER TABLE "role_permissions"
      DROP COLUMN IF EXISTS "is_restricted"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "role_permissions"
      ADD COLUMN "is_restricted" boolean NOT NULL DEFAULT false
    `);
  }
}
