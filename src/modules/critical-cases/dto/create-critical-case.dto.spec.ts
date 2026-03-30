import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateCriticalCaseDto } from './create-critical-case.dto';
import { RISK_LEVEL } from '@/database/entities/critical-case.entity';

function makeDto(overrides: Record<string, unknown> = {}): CreateCriticalCaseDto {
  return plainToInstance(CreateCriticalCaseDto, {
    caseId: 'case-001',
    riskLevel: 'high',
    riskType: 'suicidal ideation',
    ...overrides,
  });
}

describe('CreateCriticalCaseDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(
      makeDto({
        assessmentNotes: 'Employee expressed passive suicidal ideation.',
        actionTaken: 'Referred to crisis counselor immediately.',
        status: 'active',
      }),
    );
    expect(errors).toHaveLength(0);
  });

  describe('caseId', () => {
    it('should fail when caseId is missing', async () => {
      const errors = await validate(makeDto({ caseId: undefined }));
      expect(errors.filter((e) => e.property === 'caseId').length).toBeGreaterThan(0);
    });
  });

  describe('riskLevel', () => {
    it('should accept all valid RISK_LEVEL values', async () => {
      for (const riskLevel of RISK_LEVEL) {
        const errors = await validate(makeDto({ riskLevel }));
        expect(errors.filter((e) => e.property === 'riskLevel')).toHaveLength(0);
      }
    });

    it('should reject invalid riskLevel values', async () => {
      const errors = await validate(makeDto({ riskLevel: 'extreme' }));
      expect(errors.filter((e) => e.property === 'riskLevel').length).toBeGreaterThan(0);
    });

    it('should fail when riskLevel is missing', async () => {
      const errors = await validate(makeDto({ riskLevel: undefined }));
      expect(errors.filter((e) => e.property === 'riskLevel').length).toBeGreaterThan(0);
    });
  });

  describe('riskType', () => {
    it('should fail when riskType is missing', async () => {
      const errors = await validate(makeDto({ riskType: undefined }));
      expect(errors.filter((e) => e.property === 'riskType').length).toBeGreaterThan(0);
    });
  });

  describe('assessmentNotes', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto({ assessmentNotes: undefined }));
      expect(errors.filter((e) => e.property === 'assessmentNotes')).toHaveLength(0);
    });
  });

  describe('actionTaken', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto({ actionTaken: undefined }));
      expect(errors.filter((e) => e.property === 'actionTaken')).toHaveLength(0);
    });
  });

  describe('status', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'status')).toHaveLength(0);
    });

    it('should reject an invalid status value', async () => {
      const errors = await validate(makeDto({ status: 'garbage' }));
      expect(errors.filter((e) => e.property === 'status').length).toBeGreaterThan(0);
    });
  });
});
