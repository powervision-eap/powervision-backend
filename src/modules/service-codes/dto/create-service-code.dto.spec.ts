import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateServiceCodeDto } from './create-service-code.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateServiceCodeDto {
  return plainToInstance(CreateServiceCodeDto, {
    code: 'EAP001',
    name: 'Counseling Service',
    category: 'Mental Health',
    ...overrides,
  });
}

describe('CreateServiceCodeDto', () => {
  it('should pass with all required fields', async () => {
    const dto = makeDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const dto = makeDto({
      description: 'A comprehensive counseling service',
      requestProcessorEmail: 'counselor@example.com',
      isBillable: true,
      isActive: true,
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should fail when code is missing', async () => {
    const dto = makeDto({ code: undefined });
    const errors = await validate(dto);
    const codeErrors = errors.filter((e) => e.property === 'code');
    expect(codeErrors.length).toBeGreaterThan(0);
  });

  it('should fail when name is missing', async () => {
    const dto = makeDto({ name: undefined });
    const errors = await validate(dto);
    const nameErrors = errors.filter((e) => e.property === 'name');
    expect(nameErrors.length).toBeGreaterThan(0);
  });

  it('should fail when category is missing', async () => {
    const dto = makeDto({ category: undefined });
    const errors = await validate(dto);
    const categoryErrors = errors.filter((e) => e.property === 'category');
    expect(categoryErrors.length).toBeGreaterThan(0);
  });

  it('should fail when requestProcessorEmail is not a valid email', async () => {
    const dto = makeDto({ requestProcessorEmail: 'not-an-email' });
    const errors = await validate(dto);
    const emailErrors = errors.filter((e) => e.property === 'requestProcessorEmail');
    expect(emailErrors.length).toBeGreaterThan(0);
  });

  it('should fail when code exceeds 20 characters', async () => {
    const dto = makeDto({ code: 'A'.repeat(21) });
    const errors = await validate(dto);
    const codeErrors = errors.filter((e) => e.property === 'code');
    expect(codeErrors.length).toBeGreaterThan(0);
  });

  it('should fail when name exceeds 100 characters', async () => {
    const dto = makeDto({ name: 'A'.repeat(101) });
    const errors = await validate(dto);
    const nameErrors = errors.filter((e) => e.property === 'name');
    expect(nameErrors.length).toBeGreaterThan(0);
  });

  it('should accept valid email for requestProcessorEmail', async () => {
    const dto = makeDto({ requestProcessorEmail: 'processor@powervisioneap.com' });
    const errors = await validate(dto);
    const emailErrors = errors.filter((e) => e.property === 'requestProcessorEmail');
    expect(emailErrors).toHaveLength(0);
  });

  it('should pass without optional fields', async () => {
    const dto = makeDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  describe('serviceRecipient', () => {
    it('should pass when omitted (optional)', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'serviceRecipient');
      expect(fieldErrors).toHaveLength(0);
    });

    it.each(['employee', 'dependent', 'both'])(
      'should accept valid serviceRecipient "%s"',
      async (value) => {
        const dto = makeDto({ serviceRecipient: value });
        const errors = await validate(dto);
        const fieldErrors = errors.filter((e) => e.property === 'serviceRecipient');
        expect(fieldErrors).toHaveLength(0);
      },
    );

    it('should reject invalid serviceRecipient', async () => {
      const dto = makeDto({ serviceRecipient: 'family' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'serviceRecipient');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });
});
