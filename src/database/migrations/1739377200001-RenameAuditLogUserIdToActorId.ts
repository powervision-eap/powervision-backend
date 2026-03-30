import { type MigrationInterface, type QueryRunner } from 'typeorm';

/**
 * Renames `user_id` column to `actor_id` in the `audit_logs` table and updates
 * the associated index.
 *
 * Safe for both environments:
 *  - Databases that still have the old `user_id` column (perform rename + index swap)
 *  - Fresh databases already created with `actor_id` (skip rename, ensure index exists)
 */
export class RenameAuditLogUserIdToActorId1739377200001 implements MigrationInterface {
  name = 'RenameAuditLogUserIdToActorId1739377200001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check whether the old column name still exists
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const rows: Array<{ column_name: string }> = await queryRunner.query(
      `SELECT column_name
         FROM information_schema.columns
        WHERE table_name   = 'audit_logs'
          AND column_name  = 'user_id'
          AND table_schema = current_schema()`,
    );

    if (rows.length > 0) {
      // Rename column
      await queryRunner.query(`ALTER TABLE audit_logs RENAME COLUMN user_id TO actor_id`);

      // Drop any existing index on the old column (TypeORM may have generated one)
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const oldIndexes: Array<{ indexname: string }> = await queryRunner.query(
        `SELECT indexname
           FROM pg_indexes
          WHERE tablename  = 'audit_logs'
            AND schemaname = current_schema()
            AND indexname  LIKE '%user_id%'`,
      );

      for (const { indexname } of oldIndexes) {
        await queryRunner.query(`DROP INDEX IF EXISTS "${indexname}"`);
      }
    }

    // Ensure the canonical index on actor_id exists
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_audit_logs_actor_id" ON audit_logs (actor_id)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Only reverse if actor_id column exists (it always should after up())
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const rows: Array<{ column_name: string }> = await queryRunner.query(
      `SELECT column_name
         FROM information_schema.columns
        WHERE table_name   = 'audit_logs'
          AND column_name  = 'actor_id'
          AND table_schema = current_schema()`,
    );

    if (rows.length > 0) {
      await queryRunner.query(`ALTER TABLE audit_logs RENAME COLUMN actor_id TO user_id`);

      // Swap indexes only when the column rename actually happened
      await queryRunner.query(`DROP INDEX IF EXISTS "IDX_audit_logs_actor_id"`);
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_audit_logs_user_id" ON audit_logs (user_id)`,
      );
    }
  }
}
