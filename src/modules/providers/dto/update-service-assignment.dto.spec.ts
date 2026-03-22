import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateServiceAssignmentDto } from './update-service-assignment.dto';

function makeDto(overrides: Record<string, unknown> = {}): UpdateServiceAssignmentDto {
  return plainToInstance(UpdateServiceAssignmentDto, overrides);
}

describe('UpdateServiceAssignmentDto', () => {
  it('should pass with empty object (all fields optional via PartialType)', async () => {
    const dto = makeDto({});
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass with a single field override (isPrimary: true)', async () => {
    const dto = makeDto({ isPrimary: true });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass with a single field override (startDate)', async () => {
    const dto = makeDto({ startDate: '2026-05-01' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass with a single field override (endDate)', async () => {
    const dto = makeDto({ endDate: '2027-04-30' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should still reject invalid UUID for providerId when provided', async () => {
    const dto = makeDto({ providerId: 'nope' });
    const errors = await validate(dto);
    const fieldErrors = errors.filter((e) => e.property === 'providerId');
    expect(fieldErrors.length).toBeGreaterThan(0);
  });

  it('should still reject invalid UUID for accountId when provided', async () => {
    const dto = makeDto({ accountId: 'nope' });
    const errors = await validate(dto);
    const fieldErrors = errors.filter((e) => e.property === 'accountId');
    expect(fieldErrors.length).toBeGreaterThan(0);
  });

  it('should still reject invalid startDate when provided', async () => {
    const dto = makeDto({ startDate: 'bad-date' });
    const errors = await validate(dto);
    const fieldErrors = errors.filter((e) => e.property === 'startDate');
    expect(fieldErrors.length).toBeGreaterThan(0);
  });

  it('should accept a valid UUID for providerId when provided', async () => {
    const dto = makeDto({ providerId: '550e8400-e29b-41d4-a716-446655440000' });
    const errors = await validate(dto);
    const fieldErrors = errors.filter((e) => e.property === 'providerId');
    expect(fieldErrors).toHaveLength(0);
  });
});
