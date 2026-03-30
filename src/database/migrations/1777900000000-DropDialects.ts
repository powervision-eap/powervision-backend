import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropDialects1777900000000 implements MigrationInterface {
  name = 'DropDialects1777900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Client decision: dialect field is not needed — removed from product.
    // Remove all dialect reference items and the dialects column from providers.
    await queryRunner.query(`DELETE FROM "reference_items" WHERE "category" = 'dialect'`);
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "dialects"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "dialects" jsonb`);
    await queryRunner.query(`
      INSERT INTO "reference_items" ("id", "category", "value", "label", "description", "sort_order", "is_active", "is_system", "created_at", "updated_at") VALUES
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
    `);
  }
}
