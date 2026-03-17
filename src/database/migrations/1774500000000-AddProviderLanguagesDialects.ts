import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProviderLanguagesDialects1774500000000 implements MigrationInterface {
  name = 'AddProviderLanguagesDialects1774500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "languages" jsonb`);
    await queryRunner.query(`ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "dialects" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "dialects"`);
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "languages"`);
  }
}
