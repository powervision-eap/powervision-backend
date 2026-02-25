import { MigrationInterface, QueryRunner } from 'typeorm';

export class BackfillUserRoleIds1740400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Ensure role_id column exists
    await queryRunner.query(`
      ALTER TABLE users 
      ADD COLUMN IF NOT EXISTS role_id UUID
    `);

    // Case-insensitive mapping from old role strings to new Role names
    const roleMapping: Record<string, string> = {
      super_admin: 'Super_Admin',
      admin: 'InformationSystems_Admin', // Primary admin mapping
      manager: 'EAPCounseling_Manager', // Default manager mapping
      consultant: 'EAPCounseling_Counselor',
      counselor: 'EAPCounseling_Counselor',
      hr_poc: 'AccountManagement_Staff',
      account_manager: 'AccountManagement_Manager',
      hotline: 'EAPIntakeSupport_Staff',
      scheduler: 'EAPIntakeSupport_Staff', // Map old scheduler role
      coordinator: 'EAPIntakeSupport_Manager', // Map old coordinator role
      provider: 'Regular_User', // External providers → mobile-only user
    };

    for (const [oldRole, newRoleName] of Object.entries(roleMapping)) {
      await queryRunner.query(
        `
        UPDATE users
        SET role_id = (SELECT id FROM roles WHERE name = $1 LIMIT 1)
        WHERE LOWER(role) = $2 AND role_id IS NULL
      `,
        [newRoleName, oldRole.toLowerCase()],
      );
    }

    // Users with unrecognized roles → set to Regular_User
    await queryRunner.query(`
      UPDATE users
      SET role_id = (SELECT id FROM roles WHERE name = 'Regular_User' LIMIT 1)
      WHERE role_id IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE users SET role_id = NULL`);
  }
}
