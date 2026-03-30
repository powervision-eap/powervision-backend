import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Add Organization & Employee Setup fields
 *
 * Purpose:
 * - Add 15 new columns to Account entity (inception/termination dates, account type, billing info, manager, parent account)
 * - Add 7 new columns to Contract entity (description, type info, currency, rate, data destruction)
 * - Add 4 new columns to AccountPoc entity (job title, contact level, address, department)
 * - Add 5 new columns to Employee entity (hire/separation dates, emergency contact relationship, EAP info source, office location)
 *
 * Total: 31 new columns across 4 entities
 */
export class AddOrganizationEmployeeSetupFields1740500000000 implements MigrationInterface {
  name = 'AddOrganizationEmployeeSetupFields1740500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ===== Account entity: Add 15 new columns =====

    // Date fields
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "inception_date" date
    `);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "termination_date" date
    `);

    // Account classification
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "account_type" varchar(50)
    `);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "alias" varchar(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "primary_office" varchar(255)
    `);

    // Address fields
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "zip_code" varchar(20)
    `);

    // Billing address fields
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "billing_address" varchar(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "billing_city" varchar(100)
    `);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "billing_state" varchar(50)
    `);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "billing_zip_code" varchar(20)
    `);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "billing_country" varchar(100)
    `);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "billing_same_as_mailing" boolean NOT NULL DEFAULT false
    `);

    // Infomercials format
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "infomercials_format" varchar(50)
    `);

    // Foreign key relationships
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "manager_id" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD CONSTRAINT "FK_accounts_manager" 
      FOREIGN KEY ("manager_id") REFERENCES "users"("id") ON DELETE SET NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "accounts" ADD COLUMN "parent_account_id" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "accounts" ADD CONSTRAINT "FK_accounts_parent" 
      FOREIGN KEY ("parent_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL
    `);

    // ===== Contract entity: Add 7 new columns =====

    await queryRunner.query(`
      ALTER TABLE "contracts" ADD COLUMN "description" text
    `);
    await queryRunner.query(`
      ALTER TABLE "contracts" ADD COLUMN "contract_type" varchar(50)
    `);
    await queryRunner.query(`
      ALTER TABLE "contracts" ADD COLUMN "client_type" varchar(50)
    `);
    await queryRunner.query(`
      ALTER TABLE "contracts" ADD COLUMN "currency" varchar(10) NOT NULL DEFAULT 'PHP'
    `);
    await queryRunner.query(`
      ALTER TABLE "contracts" ADD COLUMN "rate" decimal(10,2)
    `);
    await queryRunner.query(`
      ALTER TABLE "contracts" ADD COLUMN "rate_type" varchar(50)
    `);
    await queryRunner.query(`
      ALTER TABLE "contracts" ADD COLUMN "data_destruction_required" boolean NOT NULL DEFAULT false
    `);

    // ===== AccountPoc entity: Add 4 new columns =====

    await queryRunner.query(`
      ALTER TABLE "account_pocs" ADD COLUMN "job_title" varchar(100)
    `);
    await queryRunner.query(`
      ALTER TABLE "account_pocs" ADD COLUMN "contact_level" varchar(50)
    `);
    await queryRunner.query(`
      ALTER TABLE "account_pocs" ADD COLUMN "address" varchar(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "account_pocs" ADD COLUMN "department" varchar(100)
    `);

    // ===== Employee entity: Add 5 new columns =====

    await queryRunner.query(`
      ALTER TABLE "employees" ADD COLUMN "hire_date" date
    `);
    await queryRunner.query(`
      ALTER TABLE "employees" ADD COLUMN "separation_date" date
    `);
    await queryRunner.query(`
      ALTER TABLE "employees" ADD COLUMN "emergency_contact_relationship" varchar(100)
    `);
    await queryRunner.query(`
      ALTER TABLE "employees" ADD COLUMN "source_of_eap_info" varchar(100)
    `);
    await queryRunner.query(`
      ALTER TABLE "employees" ADD COLUMN "office_location" varchar(255)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop in reverse order

    // Employee columns
    await queryRunner.query(`ALTER TABLE "employees" DROP COLUMN "office_location"`);
    await queryRunner.query(`ALTER TABLE "employees" DROP COLUMN "source_of_eap_info"`);
    await queryRunner.query(`ALTER TABLE "employees" DROP COLUMN "emergency_contact_relationship"`);
    await queryRunner.query(`ALTER TABLE "employees" DROP COLUMN "separation_date"`);
    await queryRunner.query(`ALTER TABLE "employees" DROP COLUMN "hire_date"`);

    // AccountPoc columns
    await queryRunner.query(`ALTER TABLE "account_pocs" DROP COLUMN "department"`);
    await queryRunner.query(`ALTER TABLE "account_pocs" DROP COLUMN "address"`);
    await queryRunner.query(`ALTER TABLE "account_pocs" DROP COLUMN "contact_level"`);
    await queryRunner.query(`ALTER TABLE "account_pocs" DROP COLUMN "job_title"`);

    // Contract columns
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN "data_destruction_required"`);
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN "rate_type"`);
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN "rate"`);
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN "currency"`);
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN "client_type"`);
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN "contract_type"`);
    await queryRunner.query(`ALTER TABLE "contracts" DROP COLUMN "description"`);

    // Account columns (drop FKs first, then columns)
    await queryRunner.query(`ALTER TABLE "accounts" DROP CONSTRAINT "FK_accounts_parent"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "parent_account_id"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP CONSTRAINT "FK_accounts_manager"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "manager_id"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "infomercials_format"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "billing_same_as_mailing"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "billing_country"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "billing_zip_code"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "billing_state"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "billing_city"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "billing_address"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "zip_code"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "primary_office"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "alias"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "account_type"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "termination_date"`);
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN "inception_date"`);
  }
}
