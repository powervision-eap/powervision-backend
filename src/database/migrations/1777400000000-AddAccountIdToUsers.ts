import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAccountIdToUsers1777400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add accountId to users — nullable because admin/consultant users are not scoped to an account.
    // Only employee and HR POC users will have this set.
    await queryRunner.query(`
      ALTER TABLE users
      ADD COLUMN account_id uuid REFERENCES accounts(id) ON DELETE SET NULL
    `);

    await queryRunner.query(`
      CREATE INDEX idx_users_account_id ON users (account_id) WHERE account_id IS NOT NULL
    `);

    // Backfill existing POC users: look up the account from account_pocs via userId
    await queryRunner.query(`
      UPDATE users u
      SET account_id = ap.account_id
      FROM account_pocs ap
      WHERE ap.user_id = u.id
        AND ap.deleted_at IS NULL
        AND u.is_hr_poc = true
        AND u.account_id IS NULL
    `);

    // Backfill existing employee users: match by email → employee → accountId
    await queryRunner.query(`
      UPDATE users u
      SET account_id = e.account_id
      FROM employees e
      WHERE LOWER(e.email) = LOWER(u.email)
        AND e.deleted_at IS NULL
        AND u.account_id IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_users_account_id`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS account_id`);
  }
}
