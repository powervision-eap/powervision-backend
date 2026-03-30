import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddServiceCodeServiceRecipient1773500000000 implements MigrationInterface {
  name = 'AddServiceCodeServiceRecipient1773500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "service_codes"
        ADD COLUMN IF NOT EXISTS "service_recipient" varchar(30) DEFAULT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "service_codes" DROP COLUMN IF EXISTS "service_recipient"`,
    );
  }
}
