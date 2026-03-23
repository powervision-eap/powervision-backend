import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds account_id to reference_items to support per-account custom lookup values.
 *
 * Uniqueness strategy (two partial indexes instead of one):
 * PostgreSQL treats NULL ≠ NULL in unique constraints.  A single unique index on
 * (category, value, account_id) would allow duplicate global (account_id IS NULL)
 * rows because NULL ≠ NULL means two NULLs are never "equal".  Two partial indexes
 * — one for the NULL (global) case, one for the non-NULL (scoped) case — correctly
 * enforce uniqueness within each scope.
 */
export class AddReferenceItemAccountId1776600000000 implements MigrationInterface {
  name = 'AddReferenceItemAccountId1776600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Add nullable account_id column
    await queryRunner.query(`ALTER TABLE "reference_items" ADD COLUMN "account_id" UUID NULL`);

    // 2. Add FK to accounts
    await queryRunner.query(
      `ALTER TABLE "reference_items" ADD CONSTRAINT "FK_reference_items_account"
       FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE`,
    );

    // 3. Drop the old blanket unique constraint on (category, value).
    //    TypeORM may have generated any of these names; drop by discovery.
    await queryRunner.query(`
      DO $$ DECLARE
        cname text;
      BEGIN
        SELECT pc.conname INTO cname
        FROM pg_constraint pc
        JOIN pg_class pr ON pc.conrelid = pr.oid
        WHERE pr.relname = 'reference_items'
          AND pc.contype = 'u'
          AND pc.conkey @> ARRAY[
            (SELECT attnum FROM pg_attribute WHERE attrelid = pr.oid AND attname = 'category'),
            (SELECT attnum FROM pg_attribute WHERE attrelid = pr.oid AND attname = 'value')
          ]::smallint[]
          AND array_length(pc.conkey, 1) = 2;
        IF cname IS NOT NULL THEN
          EXECUTE 'ALTER TABLE reference_items DROP CONSTRAINT ' || quote_ident(cname);
        END IF;
      END $$
    `);

    // 4. Partial unique index for global items (account_id IS NULL)
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_reference_items_category_value_global"
        ON "reference_items" ("category", "value")
        WHERE "account_id" IS NULL AND "deleted_at" IS NULL
    `);

    // 5. Partial unique index for account-scoped items (account_id IS NOT NULL)
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_reference_items_category_value_account"
        ON "reference_items" ("category", "value", "account_id")
        WHERE "account_id" IS NOT NULL AND "deleted_at" IS NULL
    `);

    // 6. Lookup index for category + account queries
    await queryRunner.query(`
      CREATE INDEX "IDX_reference_items_category_account"
        ON "reference_items" ("category", "account_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_reference_items_category_account"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_reference_items_category_value_account"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_reference_items_category_value_global"`);
    await queryRunner.query(
      `ALTER TABLE "reference_items" DROP CONSTRAINT IF EXISTS "FK_reference_items_account"`,
    );
    await queryRunner.query(`ALTER TABLE "reference_items" DROP COLUMN IF EXISTS "account_id"`);
    // Restore original blanket unique constraint
    await queryRunner.query(
      `ALTER TABLE "reference_items" ADD CONSTRAINT "UQ_reference_items_category_value" UNIQUE ("category", "value")`,
    );
  }
}
