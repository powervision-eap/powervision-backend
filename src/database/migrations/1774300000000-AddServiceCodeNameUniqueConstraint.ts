import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Add a unique constraint on service_codes.name (case-insensitive via LOWER index)
 * so duplicate service type names are rejected at the DB level.
 */
export class AddServiceCodeNameUniqueConstraint1774300000000 implements MigrationInterface {
  name = 'AddServiceCodeNameUniqueConstraint1774300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Unique index on lower(name) — catches duplicates regardless of capitalisation
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_service_codes_name_lower"
      ON service_codes (LOWER(name))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_service_codes_name_lower"`);
  }
}
