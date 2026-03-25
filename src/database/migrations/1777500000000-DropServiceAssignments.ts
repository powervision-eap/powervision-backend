import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropServiceAssignments1777500000000 implements MigrationInterface {
  name = 'DropServiceAssignments1777500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Client confirmed: all counselors/providers can serve all accounts — no explicit assignments needed.
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_service_assignments_provider_account"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_service_assignments_provider"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_service_assignments_account"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "service_assignments"`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Recreate the table if we ever need to roll back
    await queryRunner.query(`
      CREATE TABLE "service_assignments" (
        "id"              uuid              NOT NULL DEFAULT uuid_generate_v4(),
        "provider_id"     uuid              NOT NULL,
        "account_id"      uuid              NOT NULL,
        "service_code_id" uuid,
        "is_primary"      boolean           NOT NULL DEFAULT false,
        "start_date"      date              NOT NULL,
        "end_date"        date,
        "is_active"       boolean           NOT NULL DEFAULT true,
        "created_at"      timestamptz       NOT NULL DEFAULT now(),
        "created_by"      uuid,
        "updated_at"      timestamptz       NOT NULL DEFAULT now(),
        "updated_by"      uuid,
        "deleted_at"      timestamptz,
        CONSTRAINT "PK_service_assignments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_service_assignments_provider"
          FOREIGN KEY ("provider_id") REFERENCES "providers"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_service_assignments_account"
          FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_service_assignments_service_code"
          FOREIGN KEY ("service_code_id") REFERENCES "service_codes"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_service_assignments_provider_account" ON "service_assignments" ("provider_id", "account_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_service_assignments_provider" ON "service_assignments" ("provider_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_service_assignments_account" ON "service_assignments" ("account_id")`,
    );
  }
}
