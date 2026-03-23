import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEmailTemplateHeaderFooter1776400000000 implements MigrationInterface {
  name = 'AddEmailTemplateHeaderFooter1776400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "email_templates" ADD COLUMN IF NOT EXISTS "header_html" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "email_templates" ADD COLUMN IF NOT EXISTS "footer_html" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "email_templates" DROP COLUMN IF EXISTS "footer_html"`);
    await queryRunner.query(`ALTER TABLE "email_templates" DROP COLUMN IF EXISTS "header_html"`);
  }
}
