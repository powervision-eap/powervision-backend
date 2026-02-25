import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: ReplaceLevelWithCrudFlags
 *
 * Replaces the 7-tier `access_level` enum with flexible CRUD flags:
 *  - can_navigate, can_read, can_create, can_update, can_delete (actions)
 *  - is_restricted (scope flag: filter to own records only)
 *
 * Migration mapping from old access_level to new flags:
 *  none       → all false
 *  restricted → can_navigate=T, can_read=T, is_restricted=T
 *  navigate   → can_navigate=T only
 *  read       → can_navigate=T, can_read=T
 *  create     → can_navigate=T, can_read=T, can_create=T
 *  write      → can_navigate=T, can_read=T, can_create=T, can_update=T
 *  full       → all permissions true (including can_delete)
 */
export class ReplaceLevelWithCrudFlags1740300000000 implements MigrationInterface {
  name = 'ReplaceLevelWithCrudFlags1740300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── 1. Add the 6 new boolean flag columns ───────────────────────────────
    await queryRunner.query(`
      ALTER TABLE "role_permissions"
      ADD COLUMN IF NOT EXISTS "can_navigate" boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "can_read"     boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "can_create"   boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "can_update"   boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "can_delete"   boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "is_restricted" boolean NOT NULL DEFAULT false
    `);

    // ── 2. Migrate existing access_level data to flags ──────────────────────
    await queryRunner.query(`
      UPDATE "role_permissions"
      SET
        "can_navigate" = CASE
          WHEN "access_level" IN ('restricted', 'navigate', 'read', 'create', 'write', 'full') THEN true
          ELSE false
        END,
        "can_read" = CASE
          WHEN "access_level" IN ('restricted', 'read', 'create', 'write', 'full') THEN true
          ELSE false
        END,
        "can_create" = CASE
          WHEN "access_level" IN ('create', 'write', 'full') THEN true
          ELSE false
        END,
        "can_update" = CASE
          WHEN "access_level" IN ('write', 'full') THEN true
          ELSE false
        END,
        "can_delete" = CASE
          WHEN "access_level" = 'full' THEN true
          ELSE false
        END,
        "is_restricted" = CASE
          WHEN "access_level" = 'restricted' THEN true
          ELSE false
        END
    `);

    // ── 3. Drop the old access_level column ──────────────────────────────────
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "access_level"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // ── 1. Restore access_level column ───────────────────────────────────────
    await queryRunner.query(`
      ALTER TABLE "role_permissions"
      ADD COLUMN IF NOT EXISTS "access_level" varchar(20) NOT NULL DEFAULT 'none'
    `);

    // ── 2. Convert flags back to access_level ────────────────────────────────
    // Priority: full > write > create > restricted > read > navigate > none
    await queryRunner.query(`
      UPDATE "role_permissions"
      SET "access_level" = CASE
        WHEN "can_delete" = true THEN 'full'
        WHEN "can_update" = true THEN 'write'
        WHEN "can_create" = true THEN 'create'
        WHEN "can_read" = true AND "is_restricted" = true THEN 'restricted'
        WHEN "can_read" = true THEN 'read'
        WHEN "can_navigate" = true THEN 'navigate'
        ELSE 'none'
      END
    `);

    // ── 3. Drop the flag columns ─────────────────────────────────────────────
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "can_navigate"`);
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "can_read"`);
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "can_create"`);
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "can_update"`);
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "can_delete"`);
    await queryRunner.query(`ALTER TABLE "role_permissions" DROP COLUMN IF EXISTS "is_restricted"`);
  }
}
