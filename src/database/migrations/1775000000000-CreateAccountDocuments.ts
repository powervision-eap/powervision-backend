import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates the `account_documents` table.
 *
 * Stores files attached to an account (MOAs, NDAs, contracts, etc.).
 * Blobs live in Azure Blob Storage (container: `documents`).
 * `label`            — user-supplied display name (customisable)
 * `original_filename` — name from the upload (used for download headers)
 * `storage_path`      — blob key used to fetch/delete the file
 */
export class CreateAccountDocuments1775000000000 implements MigrationInterface {
  name = 'CreateAccountDocuments1775000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "account_documents" (
        "id"                uuid        NOT NULL DEFAULT uuid_generate_v4(),
        "created_at"        TIMESTAMPTZ NOT NULL DEFAULT now(),
        "created_by"        uuid,
        "updated_at"        TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_by"        uuid,
        "deleted_at"        TIMESTAMPTZ,
        "account_id"        uuid        NOT NULL,
        "label"             varchar(255) NOT NULL,
        "original_filename" varchar(500) NOT NULL,
        "storage_path"      varchar(1000) NOT NULL,
        "mime_type"         varchar(100),
        "file_size"         bigint,
        CONSTRAINT "PK_account_documents" PRIMARY KEY ("id"),
        CONSTRAINT "FK_account_documents_account"
          FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "IDX_account_documents_account_id" ON "account_documents" ("account_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_account_documents_account_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "account_documents"`);
  }
}
