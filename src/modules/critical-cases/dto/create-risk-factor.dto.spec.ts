import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateRiskFactorDto } from './create-risk-factor.dto';
import { RISK_FACTOR_TYPE } from '@/database/entities/risk-factor.entity';

function makeDto(overrides: Record<string, unknown> = {}): CreateRiskFactorDto {
  return plainToInstance(CreateRiskFactorDto, {
    type: 'risk',
    factor: 'History of self-harm',
    ...overrides,
  });
}

describe('CreateRiskFactorDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(makeDto({ isChecked: true, notes: 'Verified via intake form' }));
    expect(errors).toHaveLength(0);
  });

  describe('type', () => {
    it('should accept all valid RISK_FACTOR_TYPE values', async () => {
      for (const type of RISK_FACTOR_TYPE) {
        const errors = await validate(makeDto({ type }));
        expect(errors.filter((e) => e.property === 'type')).toHaveLength(0);
      }
    });

    it('should reject invalid type values', async () => {
      const errors = await validate(makeDto({ type: 'neutral' }));
      expect(errors.filter((e) => e.property === 'type').length).toBeGreaterThan(0);
    });

    it('should fail when type is missing', async () => {
      const errors = await validate(makeDto({ type: undefined }));
      expect(errors.filter((e) => e.property === 'type').length).toBeGreaterThan(0);
    });
  });

  describe('factor', () => {
    it('should fail when factor is missing', async () => {
      const errors = await validate(makeDto({ factor: undefined }));
      expect(errors.filter((e) => e.property === 'factor').length).toBeGreaterThan(0);
    });
  });

  describe('isChecked', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'isChecked')).toHaveLength(0);
    });
  });

  describe('notes', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'notes')).toHaveLength(0);
    });
  });
});
