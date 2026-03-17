import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds the two initial service-code categories into reference_items so they
 * are managed through Reference Data instead of being hardcoded in the DTO.
 *
 * Category key: `service_code_category`
 *
 * Both rows are marked is_system = true to prevent accidental deletion — they
 * have existing service_codes rows pointing to these values.  Admins can still
 * add new categories (is_system = false) via the Reference Data UI.
 */
export class SeedServiceCodeCategories1774400000000 implements MigrationInterface {
  name = 'SeedServiceCodeCategories1774400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "description", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (
          gen_random_uuid(),
          'service_code_category',
          'individual',
          'Individual',
          'Services delivered directly to an individual employee or client',
          1,
          true,
          true,
          now(),
          now()
        ),
        (
          gen_random_uuid(),
          'service_code_category',
          'organizational',
          'Organizational',
          'Services delivered to an organisation, team, or management group',
          2,
          true,
          true,
          now(),
          now()
        )
      ON CONFLICT ("category", "value") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "reference_items"
      WHERE "category" = 'service_code_category'
        AND "value" IN ('individual', 'organizational')
    `);
  }
}
