import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Aligns source_triggers labels with the final Reference Tables spec.
 *
 * Changes:
 *  - Main category: "Personal Related" → "Personal"
 *  - Sub-options: "Family Related – Others" → "Others"
 *  - Sub-options: "Personal – Others" → "Others"
 *  - Sub-options: "Work Related – Others" → "Others"
 */
export class AlignSourceTriggerLabelsWithSpec1780000000000 implements MigrationInterface {
  name = 'AlignSourceTriggerLabelsWithSpec1780000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "source_triggers" SET "name" = 'Personal', "updated_at" = now()
      WHERE "code" = 'ST_PERSONAL'
    `);

    await queryRunner.query(`
      UPDATE "source_triggers" SET "name" = 'Others', "updated_at" = now()
      WHERE "code" IN ('STF_OTHERS', 'STPE_OTHERS', 'STW_OTHERS')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "source_triggers" SET "name" = 'Personal Related', "updated_at" = now() WHERE "code" = 'ST_PERSONAL'`,
    );
    await queryRunner.query(
      `UPDATE "source_triggers" SET "name" = 'Family Related – Others', "updated_at" = now() WHERE "code" = 'STF_OTHERS'`,
    );
    await queryRunner.query(
      `UPDATE "source_triggers" SET "name" = 'Personal – Others', "updated_at" = now() WHERE "code" = 'STPE_OTHERS'`,
    );
    await queryRunner.query(
      `UPDATE "source_triggers" SET "name" = 'Work Related – Others', "updated_at" = now() WHERE "code" = 'STW_OTHERS'`,
    );
  }
}
