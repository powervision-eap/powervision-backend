import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ensures the `modality` reference category has the full set of session
 * delivery modes needed by the platform:
 *
 *   online        — Online / Virtual
 *   face_to_face  — Face to Face          ← new (was missing)
 *   pv_office     — PV Office             ← label updated
 *   client_office — Client Site / Onsite  ← already present, label preserved
 *
 * Strategy: INSERT … ON CONFLICT (category, value) DO UPDATE
 * so this migration is safe to run against a DB that already has some of
 * these rows from the previous CreateReferenceItems migration.
 *
 * The old `virtual` row is renamed to `online` by inserting the new value
 * and soft-deactivating the old one (value columns are immutable once in
 * use; we cannot UPDATE the value itself without risking FK-like breakage
 * on any stored string references).
 */
export class SeedModalityReferenceItems1773200000000 implements MigrationInterface {
  name = 'SeedModalityReferenceItems1773200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Upsert the four canonical modality values
    await queryRunner.query(`
      INSERT INTO "reference_items"
        ("id", "category", "value", "label", "description", "sort_order", "is_active", "is_system", "created_at", "updated_at")
      VALUES
        (gen_random_uuid(), 'modality', 'online',        'Online',              'Session conducted via video or phone call', 1, true, true, now(), now()),
        (gen_random_uuid(), 'modality', 'face_to_face',  'Face to Face',        'In-person session at any location',         2, true, true, now(), now()),
        (gen_random_uuid(), 'modality', 'pv_office',     'PV Office',           'In-person session at a PowerVision office', 3, true, true, now(), now()),
        (gen_random_uuid(), 'modality', 'client_office', 'Client Site / Onsite','In-person session at the client''s premises',4, true, true, now(), now())
      ON CONFLICT ("category", "value") DO UPDATE
        SET
          "label"      = EXCLUDED."label",
          "description"= EXCLUDED."description",
          "sort_order" = EXCLUDED."sort_order",
          "is_active"  = true,
          "is_system"  = true,
          "updated_at" = now()
    `);

    // 2. Retire the legacy `virtual` row — deactivate rather than delete so
    //    any existing records that stored 'virtual' as their modality still
    //    resolve gracefully in the UI.
    await queryRunner.query(`
      UPDATE "reference_items"
        SET "is_active" = false, "updated_at" = now()
      WHERE "category" = 'modality'
        AND "value"    = 'virtual'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restore virtual, remove the four upserted rows
    await queryRunner.query(`
      UPDATE "reference_items"
        SET "is_active" = true, "updated_at" = now()
      WHERE "category" = 'modality' AND "value" = 'virtual'
    `);

    await queryRunner.query(`
      DELETE FROM "reference_items"
      WHERE "category" = 'modality'
        AND "value" IN ('online', 'face_to_face')
    `);

    // Restore old pv_office / client_office labels
    await queryRunner.query(`
      UPDATE "reference_items"
        SET "label" = 'PowerVision Office', "is_system" = false, "updated_at" = now()
      WHERE "category" = 'modality' AND "value" = 'pv_office'
    `);

    await queryRunner.query(`
      UPDATE "reference_items"
        SET "label" = 'Client Site / Onsite', "is_system" = false, "updated_at" = now()
      WHERE "category" = 'modality' AND "value" = 'client_office'
    `);
  }
}
