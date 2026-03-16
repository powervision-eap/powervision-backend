import { MigrationInterface, QueryRunner } from 'typeorm';

export class SplitSessionsIncluded1773600000000 implements MigrationInterface {
  name = 'SplitSessionsIncluded1773600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Add new columns
    await queryRunner.query(`
      ALTER TABLE "program_scopes"
        ADD COLUMN IF NOT EXISTS "sessions_included_employee" int NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "sessions_included_dependent" int NOT NULL DEFAULT 0
    `);

    // Step 2: Copy existing sessions_included → sessions_included_employee
    await queryRunner.query(`
      UPDATE "program_scopes"
        SET "sessions_included_employee" = "sessions_included"
      WHERE "sessions_included" > 0
    `);

    // Step 3: Drop old column
    await queryRunner.query(`
      ALTER TABLE "program_scopes"
        DROP COLUMN IF EXISTS "sessions_included"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restore old column
    await queryRunner.query(`
      ALTER TABLE "program_scopes"
        ADD COLUMN IF NOT EXISTS "sessions_included" int NOT NULL DEFAULT 0
    `);

    // Copy employee sessions back
    await queryRunner.query(`
      UPDATE "program_scopes"
        SET "sessions_included" = "sessions_included_employee"
    `);

    // Drop new columns
    await queryRunner.query(
      `ALTER TABLE "program_scopes" DROP COLUMN IF EXISTS "sessions_included_dependent"`,
    );
    await queryRunner.query(
      `ALTER TABLE "program_scopes" DROP COLUMN IF EXISTS "sessions_included_employee"`,
    );
  }
}
