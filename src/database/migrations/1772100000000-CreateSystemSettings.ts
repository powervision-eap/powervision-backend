import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSystemSettings1772100000000 implements MigrationInterface {
  name = 'CreateSystemSettings1772100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "system_settings" (
        "id"          uuid                     NOT NULL DEFAULT uuid_generate_v4(),
        "created_at"  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "created_by"  uuid,
        "updated_at"  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_by"  uuid,
        "deleted_at"  TIMESTAMP WITH TIME ZONE,
        "key"         character varying(120)   NOT NULL,
        "value"       text                     NOT NULL,
        "description" character varying(300),
        CONSTRAINT "PK_system_settings" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_system_settings_key" UNIQUE ("key")
      )
    `);

    await queryRunner.query(`
      INSERT INTO "system_settings" ("key", "value", "description")
      VALUES
        ('session.timeout.admin_minutes',   '15', 'Inactivity timeout (minutes) for Admin roles'),
        ('session.timeout.default_minutes', '30', 'Inactivity timeout (minutes) for all other roles')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "system_settings"`);
  }
}
