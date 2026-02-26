import { type MigrationInterface, type QueryRunner } from 'typeorm';

/**
 * Updates employee status from 'terminated' to 'separated' to align with
 * updated business terminology.
 *
 * Safe for both environments:
 *  - Databases with existing 'terminated' status employees (perform update)
 *  - Fresh databases with no 'terminated' status (no-op)
 */
export class UpdateTerminatedToSeparated1772106187000 implements MigrationInterface {
  name = 'UpdateTerminatedToSeparated1772106187000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Update any employees with status='terminated' to status='separated'
    await queryRunner.query(
      `UPDATE employees SET status = 'separated' WHERE status = 'terminated'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Reverse the change: 'separated' back to 'terminated'
    await queryRunner.query(
      `UPDATE employees SET status = 'terminated' WHERE status = 'separated'`,
    );
  }
}
