import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Removes all `service_type` items from the `reference_items` table.
 *
 * Service types are managed through the dedicated `service_codes` table
 * and the Service Types sub-menu (/settings/service-codes), NOT through
 * the Reference Data page.  The `service_type` category was incorrectly
 * added to reference_items and expanded — this migration cleans it up.
 */
export class RemoveServiceTypeFromReferenceItems1779300000000 implements MigrationInterface {
  name = 'RemoveServiceTypeFromReferenceItems1779300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Soft-delete all service_type reference items (active + inactive)
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "deleted_at" = now(), "is_active" = false
      WHERE "category" = 'service_type'
        AND "deleted_at" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restore all service_type reference items
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "deleted_at" = NULL, "is_active" = true
      WHERE "category" = 'service_type'
    `);
  }
}
