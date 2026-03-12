import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateProblemCategoryDto } from './create-problem-category.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateProblemCategoryDto {
  return plainToInstance(CreateProblemCategoryDto, {
    name: 'Personal Issues',
    code: 'PERSONAL',
    ...overrides,
  });
}

describe('CreateProblemCategoryDto', () => {
  it('should pass with all required fields', async () => {
    const dto = makeDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const dto = makeDto({
      description: 'Categories for personal problems',
      categorySetId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      type: 'personal',
      sequence: 0,
      isActive: true,
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should fail when name is missing', async () => {
    const dto = makeDto({ name: undefined });
    const errors = await validate(dto);
    const nameErrors = errors.filter((e) => e.property === 'name');
    expect(nameErrors.length).toBeGreaterThan(0);
  });

  it('should fail when code is missing', async () => {
    const dto = makeDto({ code: undefined });
    const errors = await validate(dto);
    const codeErrors = errors.filter((e) => e.property === 'code');
    expect(codeErrors.length).toBeGreaterThan(0);
  });

  it('should fail when type is not in PROBLEM_CATEGORY_TYPE', async () => {
    const dto = makeDto({ type: 'invalid_type' });
    const errors = await validate(dto);
    const typeErrors = errors.filter((e) => e.property === 'type');
    expect(typeErrors.length).toBeGreaterThan(0);
  });

  it('should fail when sequence is negative', async () => {
    const dto = makeDto({ sequence: -1 });
    const errors = await validate(dto);
    const sequenceErrors = errors.filter((e) => e.property === 'sequence');
    expect(sequenceErrors.length).toBeGreaterThan(0);
  });

  it('should pass with valid type "personal"', async () => {
    const dto = makeDto({ type: 'personal' });
    const errors = await validate(dto);
    const typeErrors = errors.filter((e) => e.property === 'type');
    expect(typeErrors).toHaveLength(0);
  });

  it('should pass with valid type "work"', async () => {
    const dto = makeDto({ type: 'work' });
    const errors = await validate(dto);
    const typeErrors = errors.filter((e) => e.property === 'type');
    expect(typeErrors).toHaveLength(0);
  });

  it('should pass with valid type "family"', async () => {
    const dto = makeDto({ type: 'family' });
    const errors = await validate(dto);
    const typeErrors = errors.filter((e) => e.property === 'type');
    expect(typeErrors).toHaveLength(0);
  });

  it('should pass with valid type "partner"', async () => {
    const dto = makeDto({ type: 'partner' });
    const errors = await validate(dto);
    const typeErrors = errors.filter((e) => e.property === 'type');
    expect(typeErrors).toHaveLength(0);
  });

  it('should reject all invalid type values', async () => {
    const invalidTypes = ['romantic', 'professional', 'social', 'PERSONAL', 'Work', ''];
    for (const type of invalidTypes) {
      const dto = makeDto({ type });
      const errors = await validate(dto);
      const typeErrors = errors.filter((e) => e.property === 'type');
      expect(typeErrors.length).toBeGreaterThan(0);
    }
  });

  it('should fail when categorySetId is not a valid UUID', async () => {
    const dto = makeDto({ categorySetId: 'not-a-uuid' });
    const errors = await validate(dto);
    const uuidErrors = errors.filter((e) => e.property === 'categorySetId');
    expect(uuidErrors.length).toBeGreaterThan(0);
  });

  it('should pass with sequence of 0', async () => {
    const dto = makeDto({ sequence: 0 });
    const errors = await validate(dto);
    const sequenceErrors = errors.filter((e) => e.property === 'sequence');
    expect(sequenceErrors).toHaveLength(0);
  });
});
