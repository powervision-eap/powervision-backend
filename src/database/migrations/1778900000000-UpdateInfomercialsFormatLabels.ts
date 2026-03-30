import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Updates `infomercials_format` reference item labels to be more descriptive
 * and adds a `not_applicable` option for accounts that do not use infomercials.
 *
 * Before → After:
 *   poster → Poster Only
 *   ppt    → Presentation Slides Only
 *   both   → Poster and Presentation Slides
 *   (new)  → Not Applicable
 */
export class UpdateInfomercialsFormatLabels1778900000000 implements MigrationInterface {
  name = 'UpdateInfomercialsFormatLabels1778900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Rename existing labels
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "label" = 'Poster Only', "updated_at" = now()
      WHERE "category" = 'infomercials_format' AND "value" = 'poster'
    `);

    await queryRunner.query(`
      UPDATE "reference_items"
      SET "label" = 'Presentation Slides Only', "updated_at" = now()
      WHERE "category" = 'infomercials_format' AND "value" = 'ppt'
    `);

    await queryRunner.query(`
      UPDATE "reference_items"
      SET "label" = 'Poster and Presentation Slides', "updated_at" = now()
      WHERE "category" = 'infomercials_format' AND "value" = 'both'
    `);

    // Step 2: Insert not_applicable
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'infomercials_format', 'not_applicable', 'Not Applicable', 4, true, true, now(), now())
      ON CONFLICT DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Delete not_applicable
    await queryRunner.query(`
      DELETE FROM "reference_items"
      WHERE "category" = 'infomercials_format' AND "value" = 'not_applicable'
    `);

    // Restore original labels
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "label" = 'Poster', "updated_at" = now()
      WHERE "category" = 'infomercials_format' AND "value" = 'poster'
    `);

    await queryRunner.query(`
      UPDATE "reference_items"
      SET "label" = 'PPT', "updated_at" = now()
      WHERE "category" = 'infomercials_format' AND "value" = 'ppt'
    `);

    await queryRunner.query(`
      UPDATE "reference_items"
      SET "label" = 'Both', "updated_at" = now()
      WHERE "category" = 'infomercials_format' AND "value" = 'both'
    `);
  }
}
