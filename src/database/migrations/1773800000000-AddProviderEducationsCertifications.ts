import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProviderEducationsCertifications1773800000000 implements MigrationInterface {
  name = 'AddProviderEducationsCertifications1773800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "educations" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "providers" ADD COLUMN IF NOT EXISTS "certifications" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "certifications"`);
    await queryRunner.query(`ALTER TABLE "providers" DROP COLUMN IF EXISTS "educations"`);
  }
}
