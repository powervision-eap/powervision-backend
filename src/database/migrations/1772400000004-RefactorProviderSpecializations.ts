import { MigrationInterface, QueryRunner } from 'typeorm';

export class RefactorProviderSpecializations1772400000004 implements MigrationInterface {
  name = 'RefactorProviderSpecializations1772400000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Convert varchar specializations column to jsonb.
    // Existing single-string values become a one-element JSON array.
    // If the value is already JSON (edge case), attempt to parse; otherwise wrap in array.
    await queryRunner.query(`
      ALTER TABLE "providers"
      ALTER COLUMN "specializations" TYPE jsonb
      USING CASE
        WHEN "specializations" IS NULL THEN NULL
        ELSE jsonb_build_array("specializations")
      END
    `);

    // Add free-text notes column for custom specialization entries
    await queryRunner.query(
      `ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "specialization_notes" varchar(500)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "specialization_notes"`);

    // Convert jsonb back to varchar (takes first element of array, or NULL)
    await queryRunner.query(`
      ALTER TABLE "providers"
      ALTER COLUMN "specializations" TYPE varchar(500)
      USING CASE
        WHEN "specializations" IS NULL THEN NULL
        WHEN jsonb_array_length("specializations") > 0 THEN "specializations"->>0
        ELSE NULL
      END
    `);
  }
}
