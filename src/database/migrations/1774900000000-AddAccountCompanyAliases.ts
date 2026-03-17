import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds a `company_aliases` text-array column to the `accounts` table.
 *
 * Stores zero or more alternate company names (e.g. "JFC", "Jollibee") used
 * for search / display purposes.  Defaults to an empty array so existing rows
 * are unaffected.
 */
export class AddAccountCompanyAliases1774900000000 implements MigrationInterface {
  name = 'AddAccountCompanyAliases1774900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "accounts"
      ADD COLUMN IF NOT EXISTS "company_aliases" text[] NOT NULL DEFAULT '{}'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "accounts" DROP COLUMN IF EXISTS "company_aliases"
    `);
  }
}
