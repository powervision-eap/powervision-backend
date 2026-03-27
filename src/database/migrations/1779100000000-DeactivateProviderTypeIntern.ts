import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Deactivates the `intern` provider_type reference item.
 *
 * Intern is no longer a supported provider engagement type for the EAP platform.
 * Existing providers with type = 'intern' are unaffected (no data mutation) —
 * only the dropdown option is hidden from new selections.
 */
export class DeactivateProviderTypeIntern1779100000000 implements MigrationInterface {
  name = 'DeactivateProviderTypeIntern1779100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_active" = false, "updated_at" = now()
      WHERE "category" = 'provider_type' AND "value" = 'intern'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_active" = true, "updated_at" = now()
      WHERE "category" = 'provider_type' AND "value" = 'intern'
    `);
  }
}
