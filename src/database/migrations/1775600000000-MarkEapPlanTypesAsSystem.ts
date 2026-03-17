import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Marks the three EAP plan type reference items (basic, standard, family)
 * as system-managed (is_system = true) so they cannot be deleted via the
 * admin UI. The values themselves are immutable contract identifiers — removing
 * them would orphan existing contract records.
 */
export class MarkEapPlanTypesAsSystem1775600000000 implements MigrationInterface {
  name = 'MarkEapPlanTypesAsSystem1775600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_system" = true, "updated_at" = now()
      WHERE "category" = 'eap_plan_type'
        AND "value" IN ('basic', 'standard', 'family')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_system" = false, "updated_at" = now()
      WHERE "category" = 'eap_plan_type'
        AND "value" IN ('basic', 'standard', 'family')
    `);
  }
}
