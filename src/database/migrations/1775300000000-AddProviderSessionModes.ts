import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds `session_modes` (jsonb) to the `providers` table.
 *
 * Stores an array of modality reference-data values from the `modality`
 * category (e.g. `["online", "face_to_face"]`).  Nullable so existing rows
 * are unaffected.
 */
export class AddProviderSessionModes1775300000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "session_modes" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "session_modes"`);
  }
}
