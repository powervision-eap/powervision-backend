import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds two additional `poc_type` reference items:
 *  - data_privacy  → Data Privacy
 *  - critical_case → Critical Case
 *
 * Slotted between 'admin' (sort_order 7) and 'other' (sort_order 8).
 * 'other' is bumped to sort_order 10 so these new entries appear before it.
 */
export class AddDataPrivacyCriticalCasePocTypes1775500000000 implements MigrationInterface {
  name = 'AddDataPrivacyCriticalCasePocTypes1775500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Insert the two new items
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "description", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'poc_type', 'data_privacy',  'Data Privacy',  'Handles data privacy, PDPA compliance, and data subject requests', 8,  true, true, now(), now()),
        (gen_random_uuid(), 'poc_type', 'critical_case', 'Critical Case', 'Point of contact for critical case escalations and emergency response', 9, true, true, now(), now())
      ON CONFLICT ("category", "value") DO NOTHING
    `);

    // Push 'other' to the end so it always appears last
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "sort_order" = 10
      WHERE "category" = 'poc_type' AND "value" = 'other'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "reference_items"
      WHERE "category" = 'poc_type'
        AND "value" IN ('data_privacy', 'critical_case')
    `);

    // Restore 'other' to its original sort_order
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "sort_order" = 8
      WHERE "category" = 'poc_type' AND "value" = 'other'
    `);
  }
}
