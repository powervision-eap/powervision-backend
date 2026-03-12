import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateAccountDto } from './create-account.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateAccountDto {
  return plainToInstance(CreateAccountDto, {
    name: 'Test Company',
    headcount: 50,
    ...overrides,
  });
}

describe('CreateAccountDto', () => {
  it('should pass with all required fields (name + headcount)', async () => {
    const dto = makeDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  describe('vatStatus', () => {
    it('should pass with valid vatStatus "vat_registered"', async () => {
      const dto = makeDto({ vatStatus: 'vat_registered' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'vatStatus');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should pass with valid vatStatus "non_vat"', async () => {
      const dto = makeDto({ vatStatus: 'non_vat' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'vatStatus');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should pass with valid vatStatus "vat_exempt"', async () => {
      const dto = makeDto({ vatStatus: 'vat_exempt' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'vatStatus');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should pass with valid vatStatus "zero_rated"', async () => {
      const dto = makeDto({ vatStatus: 'zero_rated' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'vatStatus');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject invalid vatStatus value', async () => {
      const dto = makeDto({ vatStatus: 'partially_vat' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'vatStatus');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should pass when vatStatus is omitted (optional)', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'vatStatus');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('headcount', () => {
    it('should reject negative headcount', async () => {
      const dto = makeDto({ headcount: -1 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'headcount');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject non-integer headcount', async () => {
      const dto = makeDto({ headcount: 5.5 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'headcount');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });

  it('should fail when name is missing', async () => {
    const dto = plainToInstance(CreateAccountDto, { headcount: 10 });
    const errors = await validate(dto);
    const nameErrors = errors.filter((e) => e.property === 'name');
    expect(nameErrors.length).toBeGreaterThan(0);
  });
});
