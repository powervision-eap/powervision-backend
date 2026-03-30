import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Grant Accounting_Manager create + update on account_management and provider_portal.
 *
 * Previously the seed had both modules at 'read' (canCreate=false, canUpdate=false),
 * which blocked the "Add Account" and "Add Provider" flows even though the
 * providers controller @Roles already listed Accounting_Manager for write operations
 * and the UI routes were accessible.
 *
 * Access-level reference (legacyLevelToFlags):
 *   'write' → canNavigate=true, canRead=true, canCreate=true, canUpdate=true, canDelete=false
 *
 * The seed-role-definitions.ts source of truth is updated in parallel; this
 * migration ensures the already-deployed DB is corrected without a manual seed re-run.
 */
export class FixAccountingManagerPermissions1775900000000 implements MigrationInterface {
  name = 'FixAccountingManagerPermissions1775900000000';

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
        AND r.name = 'Accounting_Manager'
        AND rp.module IN ('account_management', 'provider_portal')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Revert to read-only (canCreate=false, canUpdate=false)
    await queryRunner.query(`
      UPDATE role_permissions rp
      SET
        can_navigate = true,
        can_read     = true,
        can_create   = false,
        can_update   = false,
        can_delete   = false,
        updated_at   = NOW()
      FROM roles r
      WHERE rp.role_id = r.id
        AND r.name = 'Accounting_Manager'
        AND rp.module IN ('account_management', 'provider_portal')
    `);
  }
}
