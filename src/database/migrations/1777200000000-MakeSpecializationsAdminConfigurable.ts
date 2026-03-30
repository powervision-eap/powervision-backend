import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Flips seeded specialization reference items from is_system=true to
 * is_system=false so admins can edit and delete them via the reference
 * data management UI.
 */
export class MakeSpecializationsAdminConfigurable1777200000000 implements MigrationInterface {
  name = 'MakeSpecializationsAdminConfigurable1777200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_system" = false, "updated_at" = now()
      WHERE "category" = 'specialization' AND "is_system" = true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "reference_items"
      SET "is_system" = true, "updated_at" = now()
      WHERE "category" = 'specialization' AND "is_system" = false
    `);
  }
}
