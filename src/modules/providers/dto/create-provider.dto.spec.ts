import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateProviderDto } from './create-provider.dto';
import { PROVIDER_STATUS } from '@/database/entities/provider.entity';

function makeDto(overrides: Record<string, unknown> = {}): CreateProviderDto {
  return plainToInstance(CreateProviderDto, {
    firstName: 'Maria',
    lastName: 'Santos',
    email: 'maria.santos@example.com',
    ...overrides,
  });
}

describe('CreateProviderDto', () => {
  it('should pass with all required fields', async () => {
    const dto = makeDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  describe('providerStatus', () => {
    it('should accept all valid PROVIDER_STATUS values', async () => {
      for (const status of PROVIDER_STATUS) {
        const dto = makeDto({ providerStatus: status });
        const errors = await validate(dto);
        const statusErrors = errors.filter((e) => e.property === 'providerStatus');
        expect(statusErrors).toHaveLength(0);
      }
    });

    it('should reject invalid providerStatus values', async () => {
      const invalidStatuses = ['available', 'busy', 'offline', 'fired', 'ACTIVE', 'Active', ''];
      for (const status of invalidStatuses) {
        const dto = makeDto({ providerStatus: status });
        const errors = await validate(dto);
        const statusErrors = errors.filter((e) => e.property === 'providerStatus');
        expect(statusErrors.length).toBeGreaterThan(0);
      }
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no providerStatus
      const errors = await validate(dto);
      const statusErrors = errors.filter((e) => e.property === 'providerStatus');
      expect(statusErrors).toHaveLength(0);
    });
  });

  describe('specializations', () => {
    it('should accept an array of strings', async () => {
      const dto = makeDto({ specializations: ['anxiety', 'depression', 'trauma'] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specializations');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept an empty array', async () => {
      const dto = makeDto({ specializations: [] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specializations');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject a plain string (must be array)', async () => {
      const dto = makeDto({ specializations: 'anxiety' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specializations');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject array with non-string elements', async () => {
      const dto = makeDto({ specializations: [1, 2, 3] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specializations');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no specializations
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specializations');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('specializationNotes', () => {
    it('should accept a string', async () => {
      const dto = makeDto({ specializationNotes: 'Expert in CBT and trauma-focused therapy' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specializationNotes');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no specializationNotes
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specializationNotes');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject non-string values', async () => {
      const dto = makeDto({ specializationNotes: 123 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'specializationNotes');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });

  describe('licenseTypeValue', () => {
    it('should accept a valid string under the limit', async () => {
      const dto = makeDto({ licenseTypeValue: 'lpc' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'licenseTypeValue');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept a value of exactly 100 characters', async () => {
      const dto = makeDto({ licenseTypeValue: 'a'.repeat(100) });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'licenseTypeValue');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject values longer than 100 characters', async () => {
      const dto = makeDto({ licenseTypeValue: 'a'.repeat(101) });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'licenseTypeValue');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no licenseTypeValue
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'licenseTypeValue');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('providerTypeValue', () => {
    it('should accept a valid string under the limit', async () => {
      const dto = makeDto({ providerTypeValue: 'full_time' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'providerTypeValue');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept a value of exactly 100 characters', async () => {
      const dto = makeDto({ providerTypeValue: 'b'.repeat(100) });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'providerTypeValue');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject values longer than 100 characters', async () => {
      const dto = makeDto({ providerTypeValue: 'b'.repeat(101) });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'providerTypeValue');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no providerTypeValue
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'providerTypeValue');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('workPhone', () => {
    it('should accept a valid phone string', async () => {
      const dto = makeDto({ workPhone: '+6328881234' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'workPhone');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no workPhone
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'workPhone');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject non-string values', async () => {
      const dto = makeDto({ workPhone: 6328881234 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'workPhone');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });

  describe('bio', () => {
    it('should accept a string', async () => {
      const dto = makeDto({ bio: 'Licensed clinical psychologist with 10 years of experience.' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'bio');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no bio
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'bio');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject non-string values', async () => {
      const dto = makeDto({ bio: 42 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'bio');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });

  describe('maxCaseload', () => {
    it('should accept a positive integer', async () => {
      const dto = makeDto({ maxCaseload: 25 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'maxCaseload');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept 1 (minimum boundary)', async () => {
      const dto = makeDto({ maxCaseload: 1 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'maxCaseload');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject 0 (below minimum)', async () => {
      const dto = makeDto({ maxCaseload: 0 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'maxCaseload');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject negative values', async () => {
      const dto = makeDto({ maxCaseload: -5 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'maxCaseload');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject non-integer values', async () => {
      const dto = makeDto({ maxCaseload: 25.5 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'maxCaseload');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no maxCaseload
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'maxCaseload');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('languages', () => {
    it('should accept an array of language value strings', async () => {
      const dto = makeDto({ languages: ['en', 'fil', 'ceb'] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'languages');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept an empty array', async () => {
      const dto = makeDto({ languages: [] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'languages');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject a plain string (must be array)', async () => {
      const dto = makeDto({ languages: 'en' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'languages');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject an array with non-string elements', async () => {
      const dto = makeDto({ languages: [1, 2] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'languages');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no languages
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'languages');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('dialects', () => {
    it('should accept an array of dialect value strings', async () => {
      const dto = makeDto({ dialects: ['tagalog', 'cebuano', 'ilocano'] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dialects');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept an empty array', async () => {
      const dto = makeDto({ dialects: [] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dialects');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject a plain string (must be array)', async () => {
      const dto = makeDto({ dialects: 'tagalog' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dialects');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject an array with non-string elements', async () => {
      const dto = makeDto({ dialects: [true, false] });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dialects');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const dto = makeDto(); // no dialects
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'dialects');
      expect(fieldErrors).toHaveLength(0);
    });
  });
});
