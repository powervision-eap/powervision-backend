import { MigrationInterface, QueryRunner } from 'typeorm';

export class WideRolePermissionsModuleColumn1772510000000 implements MigrationInterface {
  name = 'WideRolePermissionsModuleColumn1772510000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Widen module column from varchar(50) to varchar(60) to fit longer module keys
    // e.g. 'scheduler_portal', 'mobile_client_portal'
    await queryRunner.query(
      `ALTER TABLE "role_permissions" ALTER COLUMN "module" TYPE varchar(60)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "role_permissions" ALTER COLUMN "module" TYPE varchar(50)`,
    );
  }
}
