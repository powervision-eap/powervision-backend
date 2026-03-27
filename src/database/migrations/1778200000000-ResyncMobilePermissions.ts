import { MigrationInterface, QueryRunner } from 'typeorm';
// MIGRATION IMPORT NOTE: These imports from live source files are intentional —
// the seed is the canonical source of truth for the permission matrix.
//
// FROZEN SNAPSHOT: The ROLE_PERMISSIONS entries for all 11 CHANGED_ROLES and
// the legacyLevelToFlags AL→flag mapping were stable at migration creation time.
// Since migration data is persisted to the DB on first run, subsequent changes
// to these source files do NOT alter already-migrated databases — the SQL emitted
// by this migration is idempotent with respect to the data that was written.
//
// If the permission matrix changes in the future, create a new numbered migration
// rather than editing this file. Do NOT change this migration after it has run
// on any environment.
import { ROLE_PERMISSIONS } from '../seeds/seed-role-definitions';
import { legacyLevelToFlags } from '../entities/role-permission.entity';

/**
 * Resync the permission matrix for all roles affected by the PV App Account Matrix update.
 *
 * Changes applied:
 * - InformationSystems_Admin: mobileAccess true, all 6 mobile modules at 'full'
 * - EAPCounseling_Manager:    mobileAccess true, 5 mobile modules added
 * - EAPCounseling_Counselor:  mobileAccess true, 5 mobile modules added
 * - EAPIntakeSupport_Manager: mobile_reports 'read' added
 * - EAPIntakeSupport_Staff:   mobile_feedback 'read', mobile_reports 'none' added
 * - AccountManagement_Manager: mobileAccess true, 6 mobile modules added
 * - AccountManagement_Staff:  mobileAccess true, 4 mobile modules added
 * - TrainingServices_Manager: mobileAccess true, 5 mobile modules added
 * - TrainingServices_Staff:   mobileAccess true, 3 mobile modules added
 * - Regular_User:             mobile_feedback 'create' → 'write'
 * - Regular_User_Admin:       mobile_feedback 'create' → 'write'
 *
 * Strategy: delete-then-insert per role (not TRUNCATE — avoids touching unaffected roles).
 * role_permissions has no deleted_at (not a soft-delete table).
 */

/** Role names whose permissions need reseeding. */
const CHANGED_ROLES = [
  'InformationSystems_Admin',
  'EAPCounseling_Manager',
  'EAPCounseling_Counselor',
  'EAPIntakeSupport_Manager',
  'EAPIntakeSupport_Staff',
  'AccountManagement_Manager',
  'AccountManagement_Staff',
  'TrainingServices_Manager',
  'TrainingServices_Staff',
  'Regular_User',
  'Regular_User_Admin',
] as const;

/** Roles whose mobile_access flag changes from false to true. */
const MOBILE_ACCESS_ENABLED = [
  'InformationSystems_Admin',
  'EAPCounseling_Manager',
  'EAPCounseling_Counselor',
  'AccountManagement_Manager',
  'AccountManagement_Staff',
  'TrainingServices_Manager',
  'TrainingServices_Staff',
] as const;

export class ResyncMobilePermissions1778200000000 implements MigrationInterface {
  name = 'ResyncMobilePermissions1778200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const roleName of CHANGED_ROLES) {
      // Look up role by name using parameterized query
      const rows = await queryRunner.query(
        `SELECT id FROM roles WHERE name = $1 AND deleted_at IS NULL LIMIT 1`,
        [roleName],
      );
      if (!rows || rows.length === 0) {
        // Role not seeded yet — skip safely (will be created by seed runner)
        continue;
      }

      const roleId: string = rows[0].id;
      const permissions = ROLE_PERMISSIONS[roleName];
      if (!permissions) continue;

      // Delete all existing permissions for this role
      await queryRunner.query(`DELETE FROM role_permissions WHERE role_id = $1`, [roleId]);

      // Re-insert from the updated ROLE_PERMISSIONS matrix
      // Skip 'none' entries — absence of a row means no access
      for (const [module, level] of Object.entries(permissions)) {
        if (level === 'none') continue;
        const flags = legacyLevelToFlags(level);
        await queryRunner.query(
          `INSERT INTO role_permissions
             (id, role_id, module, can_navigate, can_read, can_create, can_update, can_delete)
           VALUES
             (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7)`,
          [
            roleId,
            module,
            flags.canNavigate ?? false,
            flags.canRead ?? false,
            flags.canCreate ?? false,
            flags.canUpdate ?? false,
            flags.canDelete ?? false,
          ],
        );
      }

      // Bump permissions_version to invalidate any cached permission sets
      await queryRunner.query(`UPDATE roles SET permissions_version = NOW() WHERE id = $1`, [
        roleId,
      ]);
    }

    // Enable mobile_access flag for roles that gained mobile access
    for (const roleName of MOBILE_ACCESS_ENABLED) {
      await queryRunner.query(
        `UPDATE roles SET mobile_access = true WHERE name = $1 AND deleted_at IS NULL`,
        [roleName],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Revert mobile_access flags
    for (const roleName of MOBILE_ACCESS_ENABLED) {
      await queryRunner.query(
        `UPDATE roles SET mobile_access = false WHERE name = $1 AND deleted_at IS NULL`,
        [roleName],
      );
    }

    // Note: down() does not restore the old permission rows because the original
    // data is not stored in this migration. Re-run the seed to restore the prior state.
    // This is acceptable — migrations in dev/staging are not rolled back in production.
  }
}
