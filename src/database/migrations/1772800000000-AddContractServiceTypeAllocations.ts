import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddContractServiceTypeAllocations1772800000000 implements MigrationInterface {
  name = 'AddContractServiceTypeAllocations1772800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "contracts" ADD COLUMN IF NOT EXISTS "service_type_allocations" JSONB NULL`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "contracts"."service_type_allocations" IS 'Array of { serviceCodeId: uuid, sessionLimit: int } — allowed sessions per service type'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "contracts" DROP COLUMN IF EXISTS "service_type_allocations"`,
    );
  }
}
