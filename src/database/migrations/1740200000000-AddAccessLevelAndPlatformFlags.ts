import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: AddAccessLevelAndPlatformFlags
 *
 * Changes:
 *  1. role_permissions  — replace the 4 boolean CRUD columns with a single
 *     `access_level` varchar column using the 7-tier PV permission model:
 *     none | restricted | navigate | read | create | write | full
 *     Existing data is migrated: the highest CRUD flag wins.
 *
 *  2. roles — add three platform-access boolean columns:
 *     admin_access, cms_access, mobile_access
 */
export class AddAccessLevelAndPlatformFlags1740200000000 implements MigrationInterface {
  name = 'AddAccessLevelAndPlatformFlags1740200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── 1a. Add access_level column to role_permissions ─────────────────────
    await queryRunner.query(`
      ALTER TABLE "role_permissions"
      ADD COLUMN IF NOT EXISTS "access_level" varchar(20) NOT NULL DEFAULT 'none'
    `);

    // ── 1b. Migrate existing CRUD booleans → access_level ───────────────────
    //  Priority: delete (full) > update (write) > create > read > navigate > none
    await queryRunner.query(`
      UPDATE "role_permissions"
      SET "access_level" = CASE
        WHEN "can_delete"  = true THEN 'full'
        WHEN "can_update"  = true THEN 'write'
        WHEN "can_create"  = true THEN 'create'
        WHEN "can_read"    = true THEN 'read'
        ELSE 'none'
      END
      WHERE "access_level" = 'none'
    `);

    // ── 1c. Drop legacy boolean columns ─────────────────────────────────────
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "can_create"`);
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "can_read"`);
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "can_update"`);
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "can_delete"`);

    // ── 2. Add platform access columns to roles ──────────────────────────────
    await queryRunner.query(`
      ALTER TABLE "roles"
      ADD COLUMN IF NOT EXISTS "admin_access"  boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "cms_access"    boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "mobile_access" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // ── Restore CRUD booleans ────────────────────────────────────────────────
    await queryRunner.query(`
      ALTER TABLE "role_permissions"
      ADD COLUMN IF NOT EXISTS "can_create" boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "can_read"   boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "can_update" boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "can_delete" boolean NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      UPDATE "role_permissions" SET
        "can_read"   = ("access_level" IN ('read','create','write','full')),
        "can_create" = ("access_level" IN ('create','write','full')),
        "can_update" = ("access_level" IN ('write','full')),
        "can_delete" = ("access_level" = 'full')
    `);

    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "access_level"`);

    // ── Remove platform columns ──────────────────────────────────────────────
    await queryRunner.query(`ALTER TABLE "roles" DROP COLUMN IF EXISTS "admin_access"`);
    await queryRunner.query(`ALTER TABLE "roles" DROP COLUMN IF EXISTS "cms_access"`);
    await queryRunner.query(`ALTER TABLE "roles" DROP COLUMN IF EXISTS "mobile_access"`);
  }
}
