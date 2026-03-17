import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Update the stale column comment on service_type_allocations.
 * The original migration only documented serviceCodeId + sessionLimit.
 * The column now stores the full allocation shape including billingType,
 * modality, faceToFacePrice, and onlinePrice.
 * No schema change — comment only.
 */
export class UpdateServiceTypeAllocationsComment1774100000000 implements MigrationInterface {
  name = 'UpdateServiceTypeAllocationsComment1774100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      COMMENT ON COLUMN "contracts"."service_type_allocations" IS
        'Array of { serviceCodeId: uuid, billingType: "plan"|"ppu", modality: "face_to_face"|"online"|"both", faceToFacePrice: decimal|null, onlinePrice: decimal|null, sessionLimit: int|null (null = unlimited) }'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      COMMENT ON COLUMN "contracts"."service_type_allocations" IS
        'Array of { serviceCodeId: uuid, sessionLimit: int } — allowed sessions per service type'
    `);
  }
}
