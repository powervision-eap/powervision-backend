import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateProblemSubcategoryDto } from './create-problem-subcategory.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateProblemSubcategoryDto {
  return plainToInstance(CreateProblemSubcategoryDto, {
    name: 'Work Stress',
    code: 'WORK_STRESS',
    ...overrides,
  });
}

describe('CreateProblemSubcategoryDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(
      makeDto({
        description: 'Issues related to occupational stress and burnout.',
        isActive: true,
      }),
    );
    expect(errors).toHaveLength(0);
  });

  describe('name', () => {
    it('should fail when name is missing', async () => {
      const errors = await validate(makeDto({ name: undefined }));
      expect(errors.filter((e) => e.property === 'name').length).toBeGreaterThan(0);
    });

    it('should accept name at exactly 100 characters', async () => {
      const errors = await validate(makeDto({ name: 'a'.repeat(100) }));
      expect(errors.filter((e) => e.property === 'name')).toHaveLength(0);
    });

    it('should reject name longer than 100 characters', async () => {
      const errors = await validate(makeDto({ name: 'a'.repeat(101) }));
      expect(errors.filter((e) => e.property === 'name').length).toBeGreaterThan(0);
    });
  });

  describe('code', () => {
    it('should fail when code is missing', async () => {
      const errors = await validate(makeDto({ code: undefined }));
      expect(errors.filter((e) => e.property === 'code').length).toBeGreaterThan(0);
    });

    it('should accept code at exactly 20 characters', async () => {
      const errors = await validate(makeDto({ code: 'A'.repeat(20) }));
      expect(errors.filter((e) => e.property === 'code')).toHaveLength(0);
    });

    it('should reject code longer than 20 characters', async () => {
      const errors = await validate(makeDto({ code: 'A'.repeat(21) }));
      expect(errors.filter((e) => e.property === 'code').length).toBeGreaterThan(0);
    });
  });

  describe('description', () => {
    it('should accept description at exactly 500 characters', async () => {
      const errors = await validate(makeDto({ description: 'd'.repeat(500) }));
      expect(errors.filter((e) => e.property === 'description')).toHaveLength(0);
    });

    it('should reject description longer than 500 characters', async () => {
      const errors = await validate(makeDto({ description: 'd'.repeat(501) }));
      expect(errors.filter((e) => e.property === 'description').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'description')).toHaveLength(0);
    });
  });

  describe('isActive', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'isActive')).toHaveLength(0);
    });
  });
});
