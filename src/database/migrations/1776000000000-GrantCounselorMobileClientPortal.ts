import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Grant EAPCounseling_Manager and EAPCounseling_Counselor write access to
 * mobile_client_portal (canNavigate, canRead, canCreate, canUpdate = true).
 *
 * Both roles already carry mobile_client_portal: 'write' in the seed
 * (seed-role-definitions.ts lines ~315 and ~327), but that fix was never
 * back-filled into the live DB with a migration.  Without this migration,
 * counselors and managers lose chat/mobile-portal access the moment a new
 * image is deployed unless a manual seed re-run happens on deploy day.
 *
 * Access-level reference (legacyLevelToFlags):
 *   'write' → canNavigate=true, canRead=true, canCreate=true, canUpdate=true, canDelete=false
 */
export class GrantCounselorMobileClientPortal1776000000000 implements MigrationInterface {
  name = 'GrantCounselorMobileClientPortal1776000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE role_permissions rp
      SET
        can_navigate = true,
        can_read     = true,
        can_create   = true,
        can_update   = true,
        can_delete   = false,
        updated_at   = NOW()
      FROM roles r
      WHERE rp.role_id = r.id
        AND r.name IN ('EAPCounseling_Manager', 'EAPCounseling_Counselor')
        AND rp.module = 'mobile_client_portal'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Revert to no access (all flags false)
    await queryRunner.query(`
      UPDATE role_permissions rp
      SET
        can_navigate = false,
        can_read     = false,
        can_create   = false,
        can_update   = false,
        can_delete   = false,
        updated_at   = NOW()
      FROM roles r
      WHERE rp.role_id = r.id
        AND r.name IN ('EAPCounseling_Manager', 'EAPCounseling_Counselor')
        AND rp.module = 'mobile_client_portal'
    `);
  }
}
