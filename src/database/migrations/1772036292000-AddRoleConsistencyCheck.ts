import { MigrationInterface, QueryRunner } from 'typeorm';
import { Logger } from '@nestjs/common';

/**
 * Migration: Add role consistency validation
 *
 * Purpose:
 * - Ensures user.role string matches user.roleEntity.name when both are present
 * - Prevents data integrity issues where role string and roleId point to different roles
 *
 * Safety:
 * - Run audit query first: SELECT u.id, u.email, u.role, r.name FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.role IS NOT NULL AND u.role_id IS NOT NULL AND u.role != r.name;
 * - If violations found, fix data before applying constraint
 * - This migration should only run AFTER 1740400000000-BackfillUserRoleIds.ts has completed successfully
 *
 * Rollback:
 * - DROP FUNCTION IF EXISTS validate_user_role_consistency CASCADE;
 */

interface ViolationRow {
  id: string;
  email: string;
  role: string;
  role_entity_name: string;
}

export class AddRoleConsistencyCheck1772036292000 implements MigrationInterface {
  name = 'AddRoleConsistencyCheck1772036292000';
  private readonly logger = new Logger('Migration:RoleConsistencyCheck');

  public async up(queryRunner: QueryRunner): Promise<void> {
    // First, audit for any existing violations
    const violations = (await queryRunner.query(`
      SELECT u.id, u.email, u.role, r.name as role_entity_name
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.role IS NOT NULL 
        AND u.role_id IS NOT NULL 
        AND u.role != r.name
        AND u.deleted_at IS NULL
    `)) as ViolationRow[];

    if (violations.length > 0) {
      this.logger.warn(
        `Found ${violations.length} role/roleId mismatches. Auto-fixing by syncing role string to roleEntity.name...`,
      );
      this.logger.warn(JSON.stringify(violations, null, 2));

      // Auto-fix: sync user.role to match roleEntity.name
      await queryRunner.query(`
        UPDATE users u
        SET role = r.name
        FROM roles r
        WHERE u.role_id = r.id
          AND u.role IS NOT NULL
          AND u.role != r.name
          AND u.deleted_at IS NULL
      `);

      this.logger.log('Role mismatches auto-corrected');
    } else {
      this.logger.log('No role consistency violations found');
    }

    // Create trigger function to validate role consistency on INSERT/UPDATE
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION validate_user_role_consistency()
      RETURNS TRIGGER AS $$
      DECLARE
        role_entity_name VARCHAR(50);
      BEGIN
        -- If both role and role_id are present, ensure they match
        IF NEW.role IS NOT NULL AND NEW.role_id IS NOT NULL THEN
          SELECT name INTO role_entity_name
          FROM roles
          WHERE id = NEW.role_id;

          IF role_entity_name IS NULL THEN
            RAISE EXCEPTION 'role_id references non-existent role';
          END IF;

          IF NEW.role != role_entity_name THEN
            RAISE EXCEPTION 'role string (%) does not match roleEntity.name (%)', NEW.role, role_entity_name;
          END IF;
        END IF;

        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    // Create trigger on users table
    await queryRunner.query(`
      CREATE TRIGGER user_role_consistency_check
      BEFORE INSERT OR UPDATE ON users
      FOR EACH ROW
      EXECUTE FUNCTION validate_user_role_consistency();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS user_role_consistency_check ON users`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS validate_user_role_consistency CASCADE`);
  }
}
