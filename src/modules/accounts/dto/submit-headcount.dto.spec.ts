import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { SubmitHeadcountDto } from './submit-headcount.dto';

describe('SubmitHeadcountDto', () => {
  const toDto = (plain: object) => plainToInstance(SubmitHeadcountDto, plain);

  it('should pass for valid dto (headcount=100, effectiveDate="2025-01-01")', async () => {
    const dto = toDto({ headcount: 100, effectiveDate: '2025-01-01' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should fail when headcount is negative', async () => {
    const dto = toDto({ headcount: -1, effectiveDate: '2025-01-01' });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].property).toBe('headcount');
  });

  it('should fail when effectiveDate is missing', async () => {
    const dto = toDto({ headcount: 100 });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'effectiveDate')).toBe(true);
  });

  it('should fail when effectiveDate is not a valid date string', async () => {
    const dto = toDto({ headcount: 100, effectiveDate: 'not-a-date' });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'effectiveDate')).toBe(true);
  });

  describe('separatedEmployees', () => {
    it('should pass with valid separatedEmployees count', async () => {
      const dto = toDto({ headcount: 100, effectiveDate: '2025-01-01', separatedEmployees: 5 });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('should pass when separatedEmployees is 0', async () => {
      const dto = toDto({ headcount: 100, effectiveDate: '2025-01-01', separatedEmployees: 0 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'separatedEmployees');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should fail when separatedEmployees is negative', async () => {
      const dto = toDto({ headcount: 100, effectiveDate: '2025-01-01', separatedEmployees: -1 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'separatedEmployees');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should pass when separatedEmployees is omitted (optional)', async () => {
      const dto = toDto({ headcount: 100, effectiveDate: '2025-01-01' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'separatedEmployees');
      expect(fieldErrors).toHaveLength(0);
    });
  });
});
