import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateAccountPocDto } from './create-account-poc.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateAccountPocDto {
  return plainToInstance(CreateAccountPocDto, {
    code: 'POC-001',
    firstName: 'Jane',
    lastName: 'Smith',
    email: 'jane.smith@company.com',
    phone: '+63 912 345 6789',
    designation: 'HR Director',
    ...overrides,
  });
}

describe('CreateAccountPocDto', () => {
  it('should pass with all required fields', async () => {
    const dto = makeDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  describe('phone (required)', () => {
    it('should fail when phone is missing', async () => {
      const dto = makeDto({ phone: undefined });
      const errors = await validate(dto);
      const phoneErrors = errors.filter((e) => e.property === 'phone');
      expect(phoneErrors.length).toBeGreaterThan(0);
    });

    it('should fail when phone is an empty string', async () => {
      const dto = makeDto({ phone: '' });
      const errors = await validate(dto);
      const phoneErrors = errors.filter((e) => e.property === 'phone');
      expect(phoneErrors.length).toBeGreaterThan(0);
    });

    it('should pass with a valid phone number', async () => {
      const dto = makeDto({ phone: '+63 912 345 6789' });
      const errors = await validate(dto);
      const phoneErrors = errors.filter((e) => e.property === 'phone');
      expect(phoneErrors).toHaveLength(0);
    });
  });

  describe('designation (required)', () => {
    it('should fail when designation is missing', async () => {
      const dto = makeDto({ designation: undefined });
      const errors = await validate(dto);
      const designationErrors = errors.filter((e) => e.property === 'designation');
      expect(designationErrors.length).toBeGreaterThan(0);
    });

    it('should fail when designation is an empty string', async () => {
      const dto = makeDto({ designation: '' });
      const errors = await validate(dto);
      const designationErrors = errors.filter((e) => e.property === 'designation');
      expect(designationErrors.length).toBeGreaterThan(0);
    });

    it('should pass with a valid designation', async () => {
      const dto = makeDto({ designation: 'HR Director' });
      const errors = await validate(dto);
      const designationErrors = errors.filter((e) => e.property === 'designation');
      expect(designationErrors).toHaveLength(0);
    });
  });

  it('should fail when email is invalid', async () => {
    const dto = makeDto({ email: 'not-an-email' });
    const errors = await validate(dto);
    const emailErrors = errors.filter((e) => e.property === 'email');
    expect(emailErrors.length).toBeGreaterThan(0);
  });

  it('should fail when code exceeds 20 characters', async () => {
    const dto = makeDto({ code: 'A'.repeat(21) });
    const errors = await validate(dto);
    const codeErrors = errors.filter((e) => e.property === 'code');
    expect(codeErrors.length).toBeGreaterThan(0);
  });

  it('should pass with optional fields populated', async () => {
    const dto = makeDto({
      jobTitle: 'Senior HR Manager',
      contactLevel: 'Executive',
      department: 'Human Resources',
      address: '123 Business Ave, BGC, Taguig',
      authorizations: ['booking', 'reports'],
      isActive: true,
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });
});
