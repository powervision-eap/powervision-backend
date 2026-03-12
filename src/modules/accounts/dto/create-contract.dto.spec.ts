import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateContractDto } from './create-contract.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateContractDto {
  return plainToInstance(CreateContractDto, {
    accountId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    contractNumber: 'CNT-2026-001',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    sessionLimit: 500,
    ...overrides,
  });
}

describe('CreateContractDto', () => {
  it('should pass with all required fields', async () => {
    const dto = makeDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  describe('retentionPeriodMonths', () => {
    it('should be optional when dataDestructionRequired is false', async () => {
      const dto = makeDto({ dataDestructionRequired: false });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'retentionPeriodMonths');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should be required when dataDestructionRequired is true', async () => {
      const dto = makeDto({ dataDestructionRequired: true });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'retentionPeriodMonths');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should pass when dataDestructionRequired is true and retentionPeriodMonths is provided', async () => {
      const dto = makeDto({ dataDestructionRequired: true, retentionPeriodMonths: 36 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'retentionPeriodMonths');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject retentionPeriodMonths of 0', async () => {
      const dto = makeDto({ dataDestructionRequired: true, retentionPeriodMonths: 0 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'retentionPeriodMonths');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject negative retentionPeriodMonths', async () => {
      const dto = makeDto({ dataDestructionRequired: true, retentionPeriodMonths: -1 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'retentionPeriodMonths');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject non-integer retentionPeriodMonths', async () => {
      const dto = makeDto({ dataDestructionRequired: true, retentionPeriodMonths: 6.5 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'retentionPeriodMonths');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });

  describe('premiumAccess', () => {
    it('should default to false when not provided', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
      expect(dto.premiumAccess).toBeUndefined(); // optional — defaults applied at entity level
    });

    it('should accept true', async () => {
      const dto = makeDto({ premiumAccess: true });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'premiumAccess');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept false', async () => {
      const dto = makeDto({ premiumAccess: false });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'premiumAccess');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject non-boolean premiumAccess', async () => {
      const dto = makeDto({ premiumAccess: 'yes' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'premiumAccess');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });

  it('should reject invalid contract status', async () => {
    const dto = makeDto({ status: 'invalid_status' });
    const errors = await validate(dto);
    const statusErrors = errors.filter((e) => e.property === 'status');
    expect(statusErrors.length).toBeGreaterThan(0);
  });

  it('should accept all valid contract statuses', async () => {
    const validStatuses = ['draft', 'active', 'expired', 'terminated'];
    for (const status of validStatuses) {
      const dto = makeDto({ status });
      const errors = await validate(dto);
      const statusErrors = errors.filter((e) => e.property === 'status');
      expect(statusErrors).toHaveLength(0);
    }
  });

  describe('currency', () => {
    it('should accept currency "PHP"', async () => {
      const dto = makeDto({ currency: 'PHP' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'currency');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept currency "USD"', async () => {
      const dto = makeDto({ currency: 'USD' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'currency');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject invalid currency "EUR"', async () => {
      const dto = makeDto({ currency: 'EUR' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'currency');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should pass when currency is omitted (optional, defaults to PHP at entity level)', async () => {
      const dto = makeDto(); // currency not specified
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'currency');
      expect(fieldErrors).toHaveLength(0);
    });
  });
});
