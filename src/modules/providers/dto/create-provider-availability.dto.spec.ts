import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateProviderAvailabilityDto } from './create-provider-availability.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateProviderAvailabilityDto {
  return plainToInstance(CreateProviderAvailabilityDto, {
    startTime: '09:00',
    endTime: '17:00',
    ...overrides,
  });
}

describe('CreateProviderAvailabilityDto', () => {
  it('should pass with all required fields', async () => {
    const dto = makeDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  describe('dayOfWeek', () => {
    it('should accept 0 (Sunday, boundary)', async () => {
      const dto = makeDto({ dayOfWeek: 0 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dayOfWeek');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept 6 (Saturday, boundary)', async () => {
      const dto = makeDto({ dayOfWeek: 6 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dayOfWeek');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject -1 (below minimum)', async () => {
      const dto = makeDto({ dayOfWeek: -1 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dayOfWeek');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject 7 (above maximum)', async () => {
      const dto = makeDto({ dayOfWeek: 7 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dayOfWeek');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject non-integer (3.5)', async () => {
      const dto = makeDto({ dayOfWeek: 3.5 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dayOfWeek');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no dayOfWeek
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dayOfWeek');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('startTime', () => {
    it('should require a string value', async () => {
      const dto = makeDto({ startTime: undefined });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'startTime');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject non-string values', async () => {
      const dto = makeDto({ startTime: 900 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'startTime');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should accept a valid time string', async () => {
      const dto = makeDto({ startTime: '08:30' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'startTime');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('endTime', () => {
    it('should require a string value', async () => {
      const dto = makeDto({ endTime: undefined });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'endTime');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject non-string values', async () => {
      const dto = makeDto({ endTime: 1700 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'endTime');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should accept a valid time string', async () => {
      const dto = makeDto({ endTime: '18:00' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'endTime');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('isRecurring', () => {
    it('should accept true', async () => {
      const dto = makeDto({ isRecurring: true });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isRecurring');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept false', async () => {
      const dto = makeDto({ isRecurring: false });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isRecurring');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject a string value', async () => {
      const dto = makeDto({ isRecurring: 'yes' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isRecurring');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no isRecurring
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isRecurring');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('specificDate', () => {
    it('should accept a valid ISO date string', async () => {
      const dto = makeDto({ specificDate: '2026-04-15' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specificDate');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject an invalid date string', async () => {
      const dto = makeDto({ specificDate: 'not-a-date' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specificDate');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no specificDate
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specificDate');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('isBlocked', () => {
    it('should accept true', async () => {
      const dto = makeDto({ isBlocked: true });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isBlocked');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept false', async () => {
      const dto = makeDto({ isBlocked: false });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isBlocked');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no isBlocked
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'isBlocked');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('reason', () => {
    it('should accept a string value', async () => {
      const dto = makeDto({ reason: 'Holiday' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'reason');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no reason
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'reason');
      expect(fieldErrors).toHaveLength(0);
    });
  });
});
