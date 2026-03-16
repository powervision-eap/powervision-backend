import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProviderReferenceFields1773100000000 implements MigrationInterface {
  name = 'AddProviderReferenceFields1773100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "providers"
         ADD COLUMN IF NOT EXISTS "license_type_value"  VARCHAR(100) NULL,
         ADD COLUMN IF NOT EXISTS "provider_type_value" VARCHAR(100) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "providers"
         DROP COLUMN IF EXISTS "license_type_value",
         DROP COLUMN IF EXISTS "provider_type_value"`,
    );
  }
}
