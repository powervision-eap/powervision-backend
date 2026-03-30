import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Normalise service_codes.category to only two values:
 *   'individual'    – services delivered directly to an employee / client
 *   'organizational' – services delivered to an organisation / group
 *
 * Mapping:
 *   therapy           → individual
 *   emergency         → individual
 *   evaluation        → individual
 *   intake            → individual
 *   consultation      → individual   (financial / legal / MH consult)
 *   education         → organizational
 *   organizational    → organizational  (already correct)
 *
 * CONSULT (Managerial Consultation) is explicitly overridden to 'organizational'
 * because it targets the management layer, not an individual client.
 */
export class NormalizeServiceCodeCategories1774200000000 implements MigrationInterface {
  name = 'NormalizeServiceCodeCategories1774200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Bulk-remap legacy categories that belong to 'individual'
    await queryRunner.query(`
      UPDATE service_codes
      SET    category = 'individual'
      WHERE  category IN ('therapy', 'emergency', 'evaluation', 'intake', 'consultation')
    `);

    // Bulk-remap legacy categories that belong to 'organizational'
    await queryRunner.query(`
      UPDATE service_codes
      SET    category = 'organizational'
      WHERE  category IN ('education')
    `);

    // Override: Managerial Consultation is an organisational service
    await queryRunner.query(`
      UPDATE service_codes
      SET    category = 'organizational'
      WHERE  code = 'CONSULT'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restore original categories by code — best-effort rollback
    const restores: Array<{ code: string; category: string }> = [
      { code: 'COUNSEL', category: 'therapy' },
      { code: 'GROUP', category: 'therapy' },
      { code: 'CRISIS', category: 'emergency' },
      { code: 'ASSESS', category: 'evaluation' },
      { code: 'CONSULT', category: 'consultation' },
      { code: 'TRAINING', category: 'education' },
      { code: 'RELATIONSHIP', category: 'therapy' },
      { code: 'FINANCIAL_CONSULT', category: 'consultation' },
      { code: 'LEGAL_CONSULT', category: 'consultation' },
      { code: 'ORIENTATION', category: 'organizational' },
      { code: 'LEARNING', category: 'organizational' },
      { code: 'MH_CONSULT', category: 'consultation' },
      { code: 'MH_POLICY', category: 'organizational' },
      { code: 'PROMO', category: 'organizational' },
      { code: 'CLIENT_MEETING', category: 'organizational' },
      { code: 'MH_SURVEY', category: 'organizational' },
      { code: 'MGMT_REFERRAL', category: 'organizational' },
      { code: 'SUPERVISOR_REFERRAL', category: 'intake' },
      { code: 'INFO_CALL', category: 'intake' },
    ];

    for (const { code, category } of restores) {
      await queryRunner.query(`UPDATE service_codes SET category = $1 WHERE code = $2`, [
        category,
        code,
      ]);
    }
  }
}
