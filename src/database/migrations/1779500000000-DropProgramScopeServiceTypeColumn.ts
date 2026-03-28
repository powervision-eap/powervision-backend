import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Drops the unused `service_type` varchar column from `program_scopes`.
 *
 * The real service reference is `service_code_id` (FK to service_codes).
 * `service_type` was a legacy freetext field that was never populated
 * (0 rows have a value). Removing it to avoid confusion with the
 * service_codes system.
 */
export class DropProgramScopeServiceTypeColumn1779500000000 implements MigrationInterface {
  name = 'DropProgramScopeServiceTypeColumn1779500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "program_scopes" DROP COLUMN IF EXISTS "service_type"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "program_scopes"
      ADD COLUMN "service_type" VARCHAR(50) NULL
    `);
  }
}
