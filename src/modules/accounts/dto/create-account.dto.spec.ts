import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateAccountDto } from './create-account.dto';
import { ACCOUNT_TYPE, INDUSTRY } from '@/database/entities/account.entity';

function makeDto(overrides: Record<string, unknown> = {}): CreateAccountDto {
  return plainToInstance(CreateAccountDto, {
    name: 'Test Company',
    address: '123 Main St, BGC, Taguig',
    vatStatus: 'vat_registered',
    tin: '123-456-789',
    ...overrides,
  });
}

describe('CreateAccountDto', () => {
  it('should pass with valid name and address (minimum required fields)', async () => {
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
      const dto = makeDto({ vatStatus: undefined });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'vatStatus');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('industry', () => {
    it('should pass with valid industry "technology"', async () => {
      const dto = makeDto({ industry: 'technology' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'industry');
      expect(fieldErrors).toHaveLength(0);
    });

    it(`should pass with every valid INDUSTRY value`, async () => {
      for (const value of INDUSTRY) {
        const dto = makeDto({ industry: value });
        const errors = await validate(dto);
        const fieldErrors = errors.filter((e) => e.property === 'industry');
        expect(fieldErrors).toHaveLength(0);
      }
    });

    it('should reject invalid industry value', async () => {
      const dto = makeDto({ industry: 'invalid_value' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'industry');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should pass when industry is omitted (optional)', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'industry');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  it('should fail when name is missing', async () => {
    const dto = plainToInstance(CreateAccountDto, {
      address: '123 Main St',
      vatStatus: 'vat_registered',
      tin: '123-456-789',
    });
    const errors = await validate(dto);
    const nameErrors = errors.filter((e) => e.property === 'name');
    expect(nameErrors.length).toBeGreaterThan(0);
  });

  describe('address (required)', () => {
    it('should fail when address is omitted', async () => {
      const dto = makeDto({ address: undefined });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'address');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });

  describe('tin', () => {
    it('should pass when tin is omitted (optional)', async () => {
      const dto = makeDto({ tin: undefined });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'tin');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('accountType', () => {
    it(`should pass with valid accountType "${ACCOUNT_TYPE[0]}"`, async () => {
      const dto = makeDto({ accountType: ACCOUNT_TYPE[0] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'accountType');
      expect(fieldErrors).toHaveLength(0);
    });

    it(`should pass with valid accountType "${ACCOUNT_TYPE[2]}"`, async () => {
      const dto = makeDto({ accountType: ACCOUNT_TYPE[2] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'accountType');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should pass with any valid string accountType (no enum constraint)', async () => {
      const dto = makeDto({ accountType: 'corporate' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'accountType');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should pass when accountType is omitted (optional)', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'accountType');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('alias', () => {
    it('should pass with valid alias', async () => {
      const dto = makeDto({ alias: 'Kapamilya Life Coaching' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'alias');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should pass when alias is omitted (optional)', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'alias');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('parentAccountId', () => {
    it('should pass with valid UUID parentAccountId', async () => {
      const dto = makeDto({ parentAccountId: '550e8400-e29b-41d4-a716-446655440000' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'parentAccountId');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject non-UUID parentAccountId', async () => {
      const dto = makeDto({ parentAccountId: 'not-a-uuid' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'parentAccountId');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should pass when parentAccountId is omitted (optional)', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'parentAccountId');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should pass when parentAccountId is explicitly null (clear parent)', async () => {
      // Regression guard for CRITICAL-1: @ValidateIf skips @IsUUID when the
      // value is null, so null must not produce a validation error.
      // The service layer accepts null to clear an existing parent relationship.
      const dto = makeDto({ parentAccountId: null });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'parentAccountId');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('birExemptionCertRef', () => {
    it('should pass with valid birExemptionCertRef', async () => {
      const dto = makeDto({ birExemptionCertRef: 'BIR-2026-0001' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'birExemptionCertRef');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should pass when birExemptionCertRef is omitted (optional)', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'birExemptionCertRef');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('billingSameAsMailing', () => {
    it('should accept true', async () => {
      const dto = makeDto({ billingSameAsMailing: true });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'billingSameAsMailing');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept false', async () => {
      const dto = makeDto({ billingSameAsMailing: false });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'billingSameAsMailing');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('categorySetId', () => {
    it('should pass with valid UUID categorySetId', async () => {
      const dto = makeDto({ categorySetId: '550e8400-e29b-41d4-a716-446655440000' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'categorySetId');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject non-UUID categorySetId', async () => {
      const dto = makeDto({ categorySetId: 'invalid' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'categorySetId');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });

  describe('brandName', () => {
    it('should pass with valid brandName string', async () => {
      const dto = makeDto({ brandName: 'PowerVision Health' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'brandName');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should pass when brandName is omitted (optional)', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'brandName');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject non-string brandName', async () => {
      const dto = makeDto({ brandName: 12345 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'brandName');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });
});
