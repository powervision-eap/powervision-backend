import { type MigrationInterface, type QueryRunner } from 'typeorm';

/**
 * Migration: Create audit_logs table
 *
 * Creates the audit_logs table in its original state (with `user_id` column).
 * The subsequent migration `1739377200001-RenameAuditLogUserIdToActorId` renames
 * `user_id` → `actor_id` and swaps the index.
 *
 * Uses `CREATE TABLE IF NOT EXISTS` so that existing environments where the table
 * was already created by TypeORM `synchronize: true` are unaffected — the migration
 * will be recorded in the migrations table and act as a safe no-op on those envs.
 *
 * Required for fresh deployments: without this migration the rename migration
 * `1739377200001` fails on a clean database because it expects the table to exist.
 */
export class CreateAuditLogs1739377199999 implements MigrationInterface {
  name = 'CreateAuditLogs1739377199999';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Ensure uuid-ossp extension is available (required for uuid_generate_v4())
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "audit_logs" (
        "id"          UUID          NOT NULL DEFAULT uuid_generate_v4(),
        "action"      VARCHAR(50)   NOT NULL,
        "entity_type" VARCHAR(50)   NOT NULL,
        "entity_id"   UUID          NULL,
        "user_id"     UUID          NOT NULL,
        "old_value"   TEXT          NULL,
        "new_value"   TEXT          NULL,
        "ip_address"  VARCHAR(45)   NULL,
        "user_agent"  VARCHAR(500)  NULL,
        "created_at"  TIMESTAMPTZ   NOT NULL DEFAULT now(),
        CONSTRAINT "PK_audit_logs" PRIMARY KEY ("id")
      )
    `);

    // Composite index: most common query pattern (entity lookups)
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_audit_logs_entity_type_entity_id"
         ON "audit_logs" ("entity_type", "entity_id")`,
    );

    // Index on user_id (renamed to actor_id by the next migration)
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_audit_logs_user_id"
         ON "audit_logs" ("user_id")`,
    );

    // Index on created_at for time-range queries
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_audit_logs_created_at"
         ON "audit_logs" ("created_at")`,
    );

    // Index on action for filtering by operation type
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_audit_logs_action"
         ON "audit_logs" ("action")`,
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // audit_logs is a SOC 2 compliance artifact — intentionally not dropped on revert.
    // Dropping this table would permanently destroy immutable audit history.
    // To undo this migration, remove the table manually after careful compliance review.
  }
}
