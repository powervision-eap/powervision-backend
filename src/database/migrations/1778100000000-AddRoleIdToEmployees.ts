import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRoleIdToEmployees1778100000000 implements MigrationInterface {
  name = 'AddRoleIdToEmployees1778100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add role_id column (nullable — existing rows will be backfilled below)
    await queryRunner.query(`
      ALTER TABLE employees ADD COLUMN IF NOT EXISTS role_id uuid
    `);

    // Add FK constraint referencing roles table (ON DELETE SET NULL keeps
    // employees valid if a role is ever removed).
    // PostgreSQL has no ADD CONSTRAINT IF NOT EXISTS for FKs — guard via pg_constraint
    // to make this idempotent on retry after partial failure.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'fk_employees_role_id'
        ) THEN
          ALTER TABLE employees
            ADD CONSTRAINT fk_employees_role_id
            FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL;
        END IF;
      END $$
    `);

    // Index for JOIN performance when loading employee + role together
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_employees_role_id ON employees (role_id)
    `);

    // Back-fill all active employees without an explicit role to Regular_User
    await queryRunner.query(`
      UPDATE employees
      SET role_id = (SELECT id FROM roles WHERE name = 'Regular_User' LIMIT 1)
      WHERE role_id IS NULL AND deleted_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_employees_role_id`);
    await queryRunner.query(`
      ALTER TABLE employees DROP CONSTRAINT IF EXISTS fk_employees_role_id
    `);
    await queryRunner.query(`
      ALTER TABLE employees DROP COLUMN IF EXISTS role_id
    `);
  }
}
