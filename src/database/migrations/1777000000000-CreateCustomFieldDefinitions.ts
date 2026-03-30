import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates the custom_field_definitions table and seeds the 5 default employee
 * organisational fields as global system fields.
 *
 * Also adds a `custom_fields` JSONB column to the employees table for storing
 * values of dynamic (non-mapped) custom fields.
 */
export class CreateCustomFieldDefinitions1777000000000 implements MigrationInterface {
  name = 'CreateCustomFieldDefinitions1777000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── 1. Create custom_field_definitions table ──
    await queryRunner.query(`
      CREATE TABLE "custom_field_definitions" (
        "id"             UUID         NOT NULL DEFAULT uuid_generate_v4(),
        "account_id"     UUID,
        "form_target"    VARCHAR(50)  NOT NULL,
        "field_key"      VARCHAR(100) NOT NULL,
        "label"          VARCHAR(255) NOT NULL,
        "field_type"     VARCHAR(20)  NOT NULL DEFAULT 'text',
        "is_active"      BOOLEAN      NOT NULL DEFAULT true,
        "is_system"      BOOLEAN      NOT NULL DEFAULT false,
        "sort_order"     INT          NOT NULL DEFAULT 0,
        "mapped_column"  VARCHAR(100),
        "created_at"     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
        "created_by"     UUID,
        "updated_at"     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
        "updated_by"     UUID,
        "deleted_at"     TIMESTAMPTZ,
        CONSTRAINT "PK_custom_field_definitions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_custom_field_definitions_account"
          FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE
      )
    `);

    // Indexes
    await queryRunner.query(`
      CREATE INDEX "IDX_custom_field_defs_account_form"
        ON "custom_field_definitions" ("account_id", "form_target")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_custom_field_defs_target_key_account"
        ON "custom_field_definitions" ("form_target", "field_key", "account_id")
        WHERE "deleted_at" IS NULL
    `);

    // ── 2. Seed 5 default employee fields (global, system) ──
    const defaults = [
      {
        fieldKey: 'department',
        label: 'Department',
        fieldType: 'select',
        mappedColumn: 'department',
        sortOrder: 0,
      },
      {
        fieldKey: 'division',
        label: 'Division',
        fieldType: 'select',
        mappedColumn: 'division',
        sortOrder: 1,
      },
      {
        fieldKey: 'work_location',
        label: 'Work Location',
        fieldType: 'select',
        mappedColumn: 'office_location',
        sortOrder: 2,
      },
      {
        fieldKey: 'business_unit',
        label: 'Business Unit',
        fieldType: 'select',
        mappedColumn: 'business_unit',
        sortOrder: 3,
      },
      {
        fieldKey: 'entity',
        label: 'Entity',
        fieldType: 'select',
        mappedColumn: 'entity',
        sortOrder: 4,
      },
    ];

    for (const def of defaults) {
      await queryRunner.query(
        `INSERT INTO "custom_field_definitions"
           ("form_target", "field_key", "label", "field_type", "is_system", "sort_order", "mapped_column", "account_id")
         VALUES ('employee', $1, $2, $3, true, $4, $5, NULL)`,
        [def.fieldKey, def.label, def.fieldType, def.sortOrder, def.mappedColumn],
      );
    }

    // ── 3. Add custom_fields JSONB to employees ──
    await queryRunner.query(`
      ALTER TABLE "employees"
        ADD COLUMN "custom_fields" JSONB DEFAULT '{}'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "employees" DROP COLUMN IF EXISTS "custom_fields"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_custom_field_defs_target_key_account"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_custom_field_defs_account_form"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "custom_field_definitions"`);
  }
}
