import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds the `infomercials_format` reference category used by the
 * Account form dropdown.
 *
 * Values: poster | ppt | both
 *
 * Idempotent — ON CONFLICT (category, value) DO NOTHING.
 */
export class SeedInfomercialsFormatReferenceItems1775100000000 implements MigrationInterface {
  name = 'SeedInfomercialsFormatReferenceItems1775100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO reference_items
        (id, category, value, label, sort_order, is_active, is_system, created_at, updated_at)
      VALUES
        (gen_random_uuid(), 'infomercials_format', 'poster', 'Poster', 1, true, true, now(), now()),
        (gen_random_uuid(), 'infomercials_format', 'ppt',    'PPT',    2, true, true, now(), now()),
        (gen_random_uuid(), 'infomercials_format', 'both',   'Both',   3, true, true, now(), now())
      ON CONFLICT (category, value) DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM reference_items
      WHERE category = 'infomercials_format'
        AND value IN ('poster', 'ppt', 'both')
    `);
  }
}
