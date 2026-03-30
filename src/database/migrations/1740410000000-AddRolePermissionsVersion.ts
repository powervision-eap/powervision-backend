import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddRolePermissionsVersion1740410000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'roles',
      new TableColumn({
        name: 'permissions_version',
        type: 'timestamptz',
        default: 'CURRENT_TIMESTAMP',
        isNullable: false,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('roles', 'permissions_version');
  }
}
