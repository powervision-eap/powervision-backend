import { MigrationInterface, QueryRunner } from 'typeorm';
import { ROLE_PERMISSIONS } from '../seeds/seed-role-definitions';
import { legacyLevelToFlags } from '../entities/role-permission.entity';

/**
 * Full resync of role_permissions for ALL 14 non-full-access roles.
 *
 * Previous migration 1778200000000 ran against an incomplete seed file.
 * Correction commits (7ead116, c491b25) updated the seed AFTER that migration
 * executed. This migration performs a complete DELETE + INSERT for every role
 * that has explicit permission entries (not Super_Admin/SystemsMaintenance_Admin
 * which use Object.fromEntries and were seeded correctly from the start).
 *
 * Also corrects InformationSystems_Admin audit trail permissions (full → read)
 * and adds settings_management + content_pages.
 *
 * Strategy: DELETE all permissions for the role, then INSERT from the current
 * seed file. This is idempotent — running it twice produces the same result.
 */
const ALL_RESYNCED_ROLES = [
  'InformationSystems_Admin',
  'AccountManagement_Admin',
  'EAPCounseling_Manager',
  'EAPCounseling_Counselor',
  'EAPIntakeSupport_Manager',
  'EAPIntakeSupport_Staff',
  'AccountManagement_Manager',
  'AccountManagement_Staff',
  'TrainingServices_Manager',
  'TrainingServices_Staff',
  'Accounting_Manager',
  'Accounting_Staff',
  'Regular_User',
  'Regular_User_Admin',
] as const;

export class FullResyncAllRolePermissions1779700000000 implements MigrationInterface {
  name = 'FullResyncAllRolePermissions1779700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const roleName of ALL_RESYNCED_ROLES) {
      const rows = await queryRunner.query(
        `SELECT id FROM roles WHERE name = $1 AND deleted_at IS NULL LIMIT 1`,
        [roleName],
      );
      if (!rows || rows.length === 0) continue;

      const roleId: string = rows[0].id;
      const permissions = ROLE_PERMISSIONS[roleName];
      if (!permissions) continue;

      // Wipe all existing permissions for this role
      await queryRunner.query(`DELETE FROM role_permissions WHERE role_id = $1`, [roleId]);

      // Insert from the corrected seed
      for (const [module, level] of Object.entries(permissions)) {
        if (level === 'none') continue;
        const flags = legacyLevelToFlags(level);
        await queryRunner.query(
          `INSERT INTO role_permissions
             (id, role_id, module, can_navigate, can_read, can_create, can_update, can_delete)
           VALUES (gen_random_uuid(), $1::uuid, $2::varchar, $3, $4, $5, $6, $7)`,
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

      // Bump permissions_version to invalidate caches
      await queryRunner.query(`UPDATE roles SET permissions_version = NOW() WHERE id = $1`, [
        roleId,
      ]);
    }

    // Ensure mobileAccess flags are correct
    // Only InformationSystems_Admin should be true (changed from false)
    await queryRunner.query(
      `UPDATE roles SET mobile_access = true 
       WHERE name = 'InformationSystems_Admin' AND deleted_at IS NULL`,
    );
    // These must be false per the Account Matrix
    const mustBeFalse = [
      'EAPCounseling_Manager',
      'EAPCounseling_Counselor',
      'AccountManagement_Manager',
      'AccountManagement_Staff',
      'TrainingServices_Manager',
      'TrainingServices_Staff',
    ];
    for (const roleName of mustBeFalse) {
      await queryRunner.query(
        `UPDATE roles SET mobile_access = false WHERE name = $1 AND deleted_at IS NULL`,
        [roleName],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Down is a no-op — re-run the seed to restore any prior state.
    // This migration is corrective; there is no meaningful "previous state" to restore.
    await queryRunner.query(`SELECT 1`);
  }
}
