import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Backfill missing permissions for AccountManagement_Admin.
 *
 * Migration 1778200000000 (ResyncMobilePermissions) reseeded permissions from
 * seed-role-definitions.ts, but the seed file was updated AFTER that migration
 * ran on dev. Three modules were added to AccountManagement_Admin in commit
 * c491b25 (settings_management, content_pages) and the matrix update
 * (user_role_security, 6 mobile modules) — these were never inserted into the DB.
 *
 * This migration inserts only the missing rows. Existing permissions are untouched.
 */
export class BackfillAcctMgmtAdminPermissions1779600000000 implements MigrationInterface {
  name = 'BackfillAcctMgmtAdminPermissions1779600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Look up AccountManagement_Admin role ID
    const rows = await queryRunner.query(
      `SELECT id FROM roles WHERE name = 'AccountManagement_Admin' AND deleted_at IS NULL LIMIT 1`,
    );
    if (!rows || rows.length === 0) return;

    const roleId: string = rows[0].id;

    // Modules to add — all at full (canNavigate + canRead + canCreate + canUpdate + canDelete)
    const fullModules = [
      'settings_management',
      'content_pages',
      'user_role_security',
      'mobile_client_portal',
      'mobile_scheduler',
      'mobile_client_history',
      'mobile_feedback',
      'mobile_dashboard',
      'mobile_reports',
    ];

    for (const mod of fullModules) {
      // INSERT only if not already present (idempotent).
      // Cast $2 to varchar to avoid PG "inconsistent types deduced for parameter" error
      // when the same param appears in both SELECT (text) and WHERE (varchar column).
      await queryRunner.query(
        `INSERT INTO role_permissions (id, role_id, module, can_navigate, can_read, can_create, can_update, can_delete)
         SELECT gen_random_uuid(), $1::uuid, $2::varchar, true, true, true, true, true
         WHERE NOT EXISTS (
           SELECT 1 FROM role_permissions WHERE role_id = $1::uuid AND module = $2::varchar
         )`,
        [roleId, mod],
      );
    }

    // Bump permissions_version to invalidate cached permissions
    await queryRunner.query(`UPDATE roles SET permissions_version = NOW() WHERE id = $1`, [roleId]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query(
      `SELECT id FROM roles WHERE name = 'AccountManagement_Admin' AND deleted_at IS NULL LIMIT 1`,
    );
    if (!rows || rows.length === 0) return;

    const roleId: string = rows[0].id;
    const modules = [
      'settings_management',
      'content_pages',
      'user_role_security',
      'mobile_client_portal',
      'mobile_scheduler',
      'mobile_client_history',
      'mobile_feedback',
      'mobile_dashboard',
      'mobile_reports',
    ];

    for (const mod of modules) {
      await queryRunner.query(`DELETE FROM role_permissions WHERE role_id = $1 AND module = $2`, [
        roleId,
        mod,
      ]);
    }
  }
}
