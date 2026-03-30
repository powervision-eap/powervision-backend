import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProgramScopeSubModality1772400000003 implements MigrationInterface {
  name = 'AddProgramScopeSubModality1772400000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "program_scopes" ADD COLUMN IF NOT EXISTS "sub_modality" varchar(50)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "program_scopes" DROP COLUMN IF EXISTS "sub_modality"`);
  }
}
