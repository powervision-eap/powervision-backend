import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEmailTemplateCategory1777600000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add category column with default 'account'
    await queryRunner.query(`
      ALTER TABLE email_templates
      ADD COLUMN IF NOT EXISTS category VARCHAR(30) NOT NULL DEFAULT 'account'
    `);

    // Create index for filtering by category
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_email_templates_category"
        ON email_templates (category)
    `);

    // Backfill categories from template code prefixes
    await queryRunner.query(`
      UPDATE email_templates SET category = 'otp'
      WHERE code IN ('OTP_LOGIN', 'OTP_PASSWORD_RESET')
    `);

    await queryRunner.query(`
      UPDATE email_templates SET category = 'password'
      WHERE code IN ('PASSWORD_RESET')
    `);

    await queryRunner.query(`
      UPDATE email_templates SET category = 'session'
      WHERE code IN (
        'SESSION_REMINDER', 'APPOINTMENT_CONFIRMATION', 'APPOINTMENT_REMINDER',
        'APPOINTMENT_CANCELLATION', 'APPOINTMENT_RESCHEDULED', 'SESSION_COMPLETION',
        'NO_SHOW_NOTIFICATION', 'FOLLOWUP_SCHEDULE', 'REENGAGEMENT_REMINDER',
        'NEW_COUNSELOR_ASSIGNED', 'POST_TEST_SCREENING'
      )
    `);

    await queryRunner.query(`
      UPDATE email_templates SET category = 'contract'
      WHERE code IN ('CONTRACT_EXPIRY_ALERT')
    `);

    await queryRunner.query(`
      UPDATE email_templates SET category = 'license'
      WHERE code IN ('LICENSE_EXPIRY_ALERT')
    `);

    await queryRunner.query(`
      UPDATE email_templates SET category = 'critical_case'
      WHERE code IN ('CRITICAL_CASE_ALERT')
    `);

    // account: WELCOME, ACCOUNT_LOCKED, EMPLOYEE_INVITE, RESEND_INVITE — already defaulted to 'account'
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_email_templates_category"`);
    await queryRunner.query(`ALTER TABLE email_templates DROP COLUMN IF EXISTS category`);
  }
}
