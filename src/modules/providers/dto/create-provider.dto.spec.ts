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
});
