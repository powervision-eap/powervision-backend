import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEmailTemplateDesignJson1777800000000 implements MigrationInterface {
  name = 'AddEmailTemplateDesignJson1777800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Nullable — legacy templates remain NULL; Maily templates populate this field.
    await queryRunner.query(
      `ALTER TABLE "email_templates" ADD COLUMN IF NOT EXISTS "design_json" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "email_templates" DROP COLUMN IF EXISTS "design_json"`);
  }
}
