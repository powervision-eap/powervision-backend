import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateServiceAssignmentDto } from './create-service-assignment.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateServiceAssignmentDto {
  return plainToInstance(CreateServiceAssignmentDto, {
    providerId: '550e8400-e29b-41d4-a716-446655440000',
    accountId: '550e8400-e29b-41d4-a716-446655440001',
    startDate: '2026-04-01',
    ...overrides,
  });
}

describe('CreateServiceAssignmentDto', () => {
  it('should pass with all required fields', async () => {
    const dto = makeDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  describe('providerId', () => {
    it('should require a UUID', async () => {
      const dto = makeDto({ providerId: undefined });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'providerId');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject a non-UUID string', async () => {
      const dto = makeDto({ providerId: 'not-uuid' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'providerId');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should accept a valid UUID', async () => {
      const dto = makeDto({ providerId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'providerId');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('accountId', () => {
    it('should require a UUID', async () => {
      const dto = makeDto({ accountId: undefined });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'accountId');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject a non-UUID string', async () => {
      const dto = makeDto({ accountId: 'not-uuid' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'accountId');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should accept a valid UUID', async () => {
      const dto = makeDto({ accountId: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'accountId');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('serviceCodeId', () => {
    it('should accept a valid UUID', async () => {
      const dto = makeDto({ serviceCodeId: 'c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a33' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'serviceCodeId');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject a non-UUID string', async () => {
      const dto = makeDto({ serviceCodeId: 'not-uuid' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'serviceCodeId');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no serviceCodeId
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'serviceCodeId');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('isPrimary', () => {
    it('should accept true', async () => {
      const dto = makeDto({ isPrimary: true });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isPrimary');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept false', async () => {
      const dto = makeDto({ isPrimary: false });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isPrimary');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject a non-boolean value', async () => {
      const dto = makeDto({ isPrimary: 'yes' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isPrimary');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no isPrimary
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isPrimary');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('startDate', () => {
    it('should require a date string', async () => {
      const dto = makeDto({ startDate: undefined });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'startDate');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject an invalid date string', async () => {
      const dto = makeDto({ startDate: 'bad' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'startDate');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should accept a valid ISO date string', async () => {
      const dto = makeDto({ startDate: '2026-07-01' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'startDate');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('endDate', () => {
    it('should accept a valid ISO date string', async () => {
      const dto = makeDto({ endDate: '2027-03-31' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'endDate');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no endDate
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'endDate');
      expect(fieldErrors).toHaveLength(0);
    });
  });
});
