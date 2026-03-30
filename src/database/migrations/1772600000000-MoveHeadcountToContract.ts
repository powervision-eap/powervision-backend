import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Move headcount from Account to Contract.
 *
 * 1. Add `contracted_headcount` (int, default 0) to `contracts`
 * 2. Add `contract_id` (uuid, nullable FK) to `headcount_history`
 * 3. Back-fill: copy each account's headcount to its active (or most recent) contract
 * 4. Back-fill: link existing headcount_history rows to the active contract
 * 5. Drop `headcount` column from `accounts`
 */
export class MoveHeadcountToContract1772600000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Add contracted_headcount to contracts
    await queryRunner.query(`
      ALTER TABLE contracts
      ADD COLUMN contracted_headcount INT NOT NULL DEFAULT 0
    `);

    // 2. Add contract_id FK to headcount_history
    await queryRunner.query(`
      ALTER TABLE headcount_history
      ADD COLUMN contract_id UUID
    `);

    await queryRunner.query(`
      ALTER TABLE headcount_history
      ADD CONSTRAINT "FK_headcount_history_contract"
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE SET NULL
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_headcount_history_contract_id"
      ON headcount_history (contract_id)
    `);

    // 3. Back-fill: copy account.headcount to the active contract
    //    (or the most recent contract if none is active)
    await queryRunner.query(`
      UPDATE contracts c
      SET contracted_headcount = a.headcount
      FROM accounts a
      WHERE c.account_id = a.id
        AND c.id = (
          SELECT id FROM contracts c2
          WHERE c2.account_id = a.id
            AND c2.deleted_at IS NULL
          ORDER BY
            CASE WHEN c2.status = 'active' THEN 0 ELSE 1 END,
            c2.end_date DESC
          LIMIT 1
        )
    `);

    // 4. Back-fill: link existing headcount_history rows to the active contract
    await queryRunner.query(`
      UPDATE headcount_history h
      SET contract_id = (
        SELECT c.id FROM contracts c
        WHERE c.account_id = h.account_id
          AND c.deleted_at IS NULL
        ORDER BY
          CASE WHEN c.status = 'active' THEN 0 ELSE 1 END,
          c.end_date DESC
        LIMIT 1
      )
      WHERE h.contract_id IS NULL
    `);

    // 5. Add separated_employees to headcount_history (Sprint 2 AC: track separated count)
    await queryRunner.query(`
      ALTER TABLE headcount_history
      ADD COLUMN separated_employees INT NOT NULL DEFAULT 0
    `);

    // 6. Drop headcount column from accounts
    await queryRunner.query(`
      ALTER TABLE accounts DROP COLUMN IF EXISTS headcount
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Re-add headcount to accounts
    await queryRunner.query(`
      ALTER TABLE accounts
      ADD COLUMN headcount INT NOT NULL DEFAULT 0
    `);

    // Back-fill: copy contracted_headcount from the active contract back to account
    await queryRunner.query(`
      UPDATE accounts a
      SET headcount = COALESCE((
        SELECT c.contracted_headcount FROM contracts c
        WHERE c.account_id = a.id
          AND c.deleted_at IS NULL
        ORDER BY
          CASE WHEN c.status = 'active' THEN 0 ELSE 1 END,
          c.end_date DESC
        LIMIT 1
      ), 0)
    `);

    // Remove separated_employees from headcount_history
    await queryRunner.query(`
      ALTER TABLE headcount_history DROP COLUMN IF EXISTS separated_employees
    `);

    // Remove contract_id from headcount_history
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_headcount_history_contract_id"`);
    await queryRunner.query(`
      ALTER TABLE headcount_history DROP CONSTRAINT IF EXISTS "FK_headcount_history_contract"
    `);
    await queryRunner.query(`
      ALTER TABLE headcount_history DROP COLUMN IF EXISTS contract_id
    `);

    // Remove contracted_headcount from contracts
    await queryRunner.query(`
      ALTER TABLE contracts DROP COLUMN IF EXISTS contracted_headcount
    `);
  }
}
