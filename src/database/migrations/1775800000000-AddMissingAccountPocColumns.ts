import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds two columns that were introduced via TYPEORM_SYNCHRONIZE in local dev
 * but never captured in a migration, causing a schema mismatch on Azure:
 *
 *   accounts.bir_exemption_cert_ref  — BIR exemption certificate reference (nullable varchar)
 *   account_pocs.is_primary          — marks the primary POC for an account (boolean, default false)
 */
export class AddMissingAccountPocColumns1775800000000 implements MigrationInterface {
  name = 'AddMissingAccountPocColumns1775800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // accounts — BIR exemption cert ref
    await queryRunner.query(`
      ALTER TABLE "accounts"
      ADD COLUMN IF NOT EXISTS "bir_exemption_cert_ref" character varying(100) NULL
    `);

    // account_pocs — is_primary flag
    await queryRunner.query(`
      ALTER TABLE "account_pocs"
      ADD COLUMN IF NOT EXISTS "is_primary" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "account_pocs" DROP COLUMN IF EXISTS "is_primary"`);
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP COLUMN IF EXISTS "bir_exemption_cert_ref"`,
    );
  }
}
