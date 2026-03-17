import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seeds expanded `language` entries (supplements the 7 seeded in CreateReferenceItems)
 * and introduces the new `dialect` category.
 *
 * Uses INSERT … ON CONFLICT DO NOTHING so re-running is safe.
 */
export class SeedLanguageDialectReferenceItems1774600000000 implements MigrationInterface {
  name = 'SeedLanguageDialectReferenceItems1774600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── New language rows (PH languages + Japanese) ──────────────────────────
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "description", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'language', 'fil', 'Filipino / Tagalog',   NULL,  2,  true, false, now(), now()),
        (gen_random_uuid(), 'language', 'ceb', 'Cebuano / Bisaya',     NULL,  3,  true, false, now(), now()),
        (gen_random_uuid(), 'language', 'ilo', 'Ilocano',              NULL,  4,  true, false, now(), now()),
        (gen_random_uuid(), 'language', 'hil', 'Hiligaynon / Ilonggo', NULL,  5,  true, false, now(), now()),
        (gen_random_uuid(), 'language', 'bcl', 'Bikol',                NULL,  6,  true, false, now(), now()),
        (gen_random_uuid(), 'language', 'war', 'Waray-Waray',          NULL,  7,  true, false, now(), now()),
        (gen_random_uuid(), 'language', 'pam', 'Kapampangan',          NULL,  8,  true, false, now(), now()),
        (gen_random_uuid(), 'language', 'ja',  'Japanese',             NULL, 11,  true, false, now(), now())
      ON CONFLICT ("category", "value") DO NOTHING
    `);

    // Align sort_order and label for the original 7 rows to the new canonical ordering
    await queryRunner.query(`
      UPDATE "reference_items" SET "sort_order" =  1 WHERE "category" = 'language' AND "value" = 'en';
      UPDATE "reference_items" SET "sort_order" =  9 WHERE "category" = 'language' AND "value" = 'es';
      UPDATE "reference_items" SET "label" = 'Mandarin Chinese', "sort_order" = 10 WHERE "category" = 'language' AND "value" = 'zh';
      UPDATE "reference_items" SET "sort_order" = 12 WHERE "category" = 'language' AND "value" = 'ko';
      UPDATE "reference_items" SET "sort_order" = 13 WHERE "category" = 'language' AND "value" = 'ar';
      UPDATE "reference_items" SET "sort_order" = 14 WHERE "category" = 'language' AND "value" = 'fr';
      UPDATE "reference_items" SET "sort_order" = 15 WHERE "category" = 'language' AND "value" = 'vi';
    `);

    // ── Dialect rows ─────────────────────────────────────────────────────────
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "description", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'dialect', 'tagalog',      'Tagalog (Metro Manila)', 'Standard Tagalog spoken in Metro Manila and surrounding provinces',  1, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'cebuano',      'Cebuano / Visayan',      'Spoken in Cebu, Bohol, parts of Mindanao',                          2, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'ilocano',      'Ilocano',                'Spoken in Ilocos Region and northern Luzon',                        3, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'hiligaynon',   'Hiligaynon / Ilonggo',  'Spoken in Western Visayas (Iloilo, Negros Occidental)',              4, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'bicolano',     'Bicolano',               'Spoken in Bicol Region',                                            5, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'waray',        'Waray-Waray',            'Spoken in Eastern Visayas (Samar, Leyte)',                          6, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'kapampangan',  'Kapampangan',            'Spoken in Pampanga and surrounding areas',                          7, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'pangasinense', 'Pangasinense',           'Spoken in Pangasinan province',                                     8, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'maranao',      'Maranao',                'Spoken around Lake Lanao, Mindanao',                                9, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'tausug',       'Tausug',                 'Spoken in the Sulu Archipelago',                                   10, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'chavacano',    'Chavacano',              'Spanish-based creole spoken in Zamboanga City',                    11, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'maguindanaon', 'Maguindanaon',           'Spoken in Maguindanao province, Mindanao',                         12, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'kinaray_a',    'Kinaray-a',              'Spoken in Antique province, Western Visayas',                      13, true, false, now(), now()),
        (gen_random_uuid(), 'dialect', 'cuyonon',      'Cuyonon',                'Spoken in Cuyo islands, Palawan',                                  14, true, false, now(), now())
      ON CONFLICT ("category", "value") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "reference_items" WHERE "category" = 'dialect'`);
    await queryRunner.query(`
      DELETE FROM "reference_items"
      WHERE "category" = 'language'
        AND "value" IN ('fil', 'ceb', 'ilo', 'hil', 'bcl', 'war', 'pam', 'ja')
    `);
  }
}
