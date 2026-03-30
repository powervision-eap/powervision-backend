import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStatusToAccountPocs1777300000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE account_pocs
      ADD COLUMN status varchar(20) NOT NULL DEFAULT 'pending'
    `);

    // Backfill existing POCs as 'active' (they were created before status tracking existed)
    await queryRunner.query(`
      UPDATE account_pocs SET status = 'active' WHERE status = 'pending'
    `);

    await queryRunner.query(`
      CREATE INDEX idx_account_pocs_status ON account_pocs (status)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_account_pocs_status`);
    await queryRunner.query(`ALTER TABLE account_pocs DROP COLUMN IF EXISTS status`);
  }
}
