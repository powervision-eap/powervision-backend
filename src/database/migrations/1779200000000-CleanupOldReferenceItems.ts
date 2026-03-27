import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * UAT cleanup — soft-deletes all old reference items that were deactivated
 * by the reference-table alignment migrations (1778600000000–1779100000000).
 *
 * Sets deleted_at so they no longer appear in the admin Reference Data page.
 * Safe for UAT — no production data references these values.
 */
export class CleanupOldReferenceItems1779200000000 implements MigrationInterface {
  name = 'CleanupOldReferenceItems1779200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Old account_type items
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "deleted_at" = now()
      WHERE "category" = 'account_type'
        AND "is_active" = false
        AND "deleted_at" IS NULL
    `);

    // Old poc_type items
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "deleted_at" = now()
      WHERE "category" = 'poc_type'
        AND "is_active" = false
        AND "deleted_at" IS NULL
    `);

    // Old service_type (training)
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "deleted_at" = now()
      WHERE "category" = 'service_type'
        AND "is_active" = false
        AND "deleted_at" IS NULL
    `);

    // Old provider_type (intern)
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "deleted_at" = now()
      WHERE "category" = 'provider_type'
        AND "is_active" = false
        AND "deleted_at" IS NULL
    `);

    // Old modality (virtual — retired earlier)
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "deleted_at" = now()
      WHERE "category" = 'modality'
        AND "is_active" = false
        AND "deleted_at" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restore — clear deleted_at on all soft-deleted inactive items
    for (const category of [
      'account_type',
      'poc_type',
      'service_type',
      'provider_type',
      'modality',
    ]) {
      await queryRunner.query(`
        UPDATE "reference_items"
        SET "deleted_at" = NULL
        WHERE "category" = '${category}'
          AND "is_active" = false
          AND "deleted_at" IS NOT NULL
      `);
    }
  }
}
