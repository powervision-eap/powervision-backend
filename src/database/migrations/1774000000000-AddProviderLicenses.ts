import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProviderLicenses1774000000000 implements MigrationInterface {
  name = 'AddProviderLicenses1774000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "licenses" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "licenses"`);
  }
}
