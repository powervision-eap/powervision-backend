import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateCriticalCaseDto } from './create-critical-case.dto';
import { RISK_LEVEL } from '@/database/entities/critical-case.entity';

function makeDto(overrides: Record<string, unknown> = {}): CreateCriticalCaseDto {
  return plainToInstance(CreateCriticalCaseDto, {
    caseId: 'case-001',
    riskLevel: 'high',
    riskType: 'suicidal ideation',
    assessmentNotes: 'Employee expressed passive suicidal ideation.',
    actionTaken: 'Referred to crisis counselor immediately.',
    assessedBy: 'user-001',
    ...overrides,
  });
}

describe('CreateCriticalCaseDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(makeDto({ status: 'active' }));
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
    it('should fail when assessmentNotes is missing', async () => {
      const errors = await validate(makeDto({ assessmentNotes: undefined }));
      expect(errors.filter((e) => e.property === 'assessmentNotes').length).toBeGreaterThan(0);
    });
  });

  describe('actionTaken', () => {
    it('should fail when actionTaken is missing', async () => {
      const errors = await validate(makeDto({ actionTaken: undefined }));
      expect(errors.filter((e) => e.property === 'actionTaken').length).toBeGreaterThan(0);
    });
  });

  describe('assessedBy', () => {
    it('should fail when assessedBy is missing', async () => {
      const errors = await validate(makeDto({ assessedBy: undefined }));
      expect(errors.filter((e) => e.property === 'assessedBy').length).toBeGreaterThan(0);
    });
  });

  describe('status', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'status')).toHaveLength(0);
    });
  });
});
