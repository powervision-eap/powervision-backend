import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeedCanonicalCategorySets1772200000000 implements MigrationInterface {
  name = 'SeedCanonicalCategorySets1772200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Step 1: Record old category_set IDs for FK remapping
    // Map old random-UUID rows by code before replacing them
    const oldRows = (await queryRunner.query(
      `SELECT id, code FROM category_sets WHERE code IN ('PERSONAL','WORK','FAMILY')`,
    )) as Array<{ id: string; code: string }>;
    const oldIdMap: Record<string, string> = {};
    for (const row of oldRows) {
      oldIdMap[row.code] = row.id;
    }

    const canonicalMap: Record<string, string> = {
      PERSONAL: '00000000-0000-0000-0000-000000000201',
      WORK: '00000000-0000-0000-0000-000000000202',
      FAMILY: '00000000-0000-0000-0000-000000000203',
      LEGAL_FIN: '00000000-0000-0000-0000-000000000204',
      HEALTH: '00000000-0000-0000-0000-000000000205',
      SUBSTANCE: '00000000-0000-0000-0000-000000000206',
      CRISIS: '00000000-0000-0000-0000-000000000207',
    };

    // Step 2: Remap problem_categories FKs from old UUIDs to canonical UUIDs
    for (const [code, canonicalId] of Object.entries(canonicalMap)) {
      const oldId = oldIdMap[code];
      if (oldId && oldId !== canonicalId) {
        await queryRunner.query(
          `UPDATE problem_categories SET category_set_id = $1 WHERE category_set_id = $2`,
          [canonicalId, oldId],
        );
      }
    }

    // Step 3: Delete old rows that have non-canonical UUIDs (FKs already remapped)
    for (const [code, oldId] of Object.entries(oldIdMap)) {
      if (oldId !== canonicalMap[code]) {
        await queryRunner.query(`DELETE FROM category_sets WHERE id = $1`, [oldId]);
      }
    }

    // Step 4: Upsert all 7 canonical category sets
    await queryRunner.query(`
      INSERT INTO "category_sets" ("id", "name", "code", "is_active")
      VALUES
        ('00000000-0000-0000-0000-000000000201', 'Personal',          'PERSONAL',  true),
        ('00000000-0000-0000-0000-000000000202', 'Work-Related',      'WORK',      true),
        ('00000000-0000-0000-0000-000000000203', 'Family',            'FAMILY',    true),
        ('00000000-0000-0000-0000-000000000204', 'Legal & Financial', 'LEGAL_FIN', true),
        ('00000000-0000-0000-0000-000000000205', 'Health & Wellness', 'HEALTH',    true),
        ('00000000-0000-0000-0000-000000000206', 'Substance Abuse',   'SUBSTANCE', true),
        ('00000000-0000-0000-0000-000000000207', 'Crisis',            'CRISIS',    true)
      ON CONFLICT ("code") DO UPDATE SET
        "id"         = EXCLUDED."id",
        "name"       = EXCLUDED."name",
        "updated_at" = now()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // WARNING: NOT FULLY REVERSIBLE.
    // This migration performed two destructive steps that cannot be safely undone:
    //   1. Old random UUIDs for PERSONAL/WORK/FAMILY were deleted and replaced with
    //      canonical UUIDs. Reverting those UUIDs would invalidate all FK references
    //      in problem_categories (and any other tables that joined on category_set_id).
    //   2. problem_categories.category_set_id rows were remapped; reversing them
    //      would require knowing the exact old UUID for each row.
    //
    // This down() only removes the 4 NEW category sets added by this migration.
    // PERSONAL / WORK / FAMILY remain with their canonical UUIDs after revert.
    await queryRunner.query(`
      DELETE FROM "category_sets"
      WHERE "code" IN ('LEGAL_FIN', 'HEALTH', 'SUBSTANCE', 'CRISIS')
    `);
  }
}
