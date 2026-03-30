import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateProviderAvailabilityDto } from './update-provider-availability.dto';

function makeDto(overrides: Record<string, unknown> = {}): UpdateProviderAvailabilityDto {
  return plainToInstance(UpdateProviderAvailabilityDto, overrides);
}

describe('UpdateProviderAvailabilityDto', () => {
  it('should pass with empty object (all fields optional via PartialType)', async () => {
    const dto = makeDto({});
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass with a single field override (startTime)', async () => {
    const dto = makeDto({ startTime: '10:00' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass with a single field override (endTime)', async () => {
    const dto = makeDto({ endTime: '18:00' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass with a single field override (isBlocked: true)', async () => {
    const dto = makeDto({ isBlocked: true });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should still reject invalid dayOfWeek value (8) when provided', async () => {
    const dto = makeDto({ dayOfWeek: 8 });
    const errors = await validate(dto);
    const fieldErrors = errors.filter((e) => e.property === 'dayOfWeek');
    expect(fieldErrors.length).toBeGreaterThan(0);
  });

  it('should still reject invalid dayOfWeek value (-1) when provided', async () => {
    const dto = makeDto({ dayOfWeek: -1 });
    const errors = await validate(dto);
    const fieldErrors = errors.filter((e) => e.property === 'dayOfWeek');
    expect(fieldErrors.length).toBeGreaterThan(0);
  });

  it('should still reject invalid specificDate when provided', async () => {
    const dto = makeDto({ specificDate: 'not-a-date' });
    const errors = await validate(dto);
    const fieldErrors = errors.filter((e) => e.property === 'specificDate');
    expect(fieldErrors.length).toBeGreaterThan(0);
  });

  it('should accept a valid specificDate when provided', async () => {
    const dto = makeDto({ specificDate: '2026-12-25' });
    const errors = await validate(dto);
    const fieldErrors = errors.filter((e) => e.property === 'specificDate');
    expect(fieldErrors).toHaveLength(0);
  });
});
