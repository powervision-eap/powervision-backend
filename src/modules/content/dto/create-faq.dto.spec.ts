import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateFaqDto, UpdateFaqDto } from './create-faq.dto';

// ─── CreateFaqDto ────────────────────────────────────────────────────────────

function makeCreateFaq(overrides: Record<string, unknown> = {}): CreateFaqDto {
  return plainToInstance(CreateFaqDto, {
    category: 'Mental Health',
    question: 'What is EAP?',
    answer: 'EAP is an Employee Assistance Program.',
    ...overrides,
  });
}

describe('CreateFaqDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeCreateFaq());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(makeCreateFaq({ sortOrder: 1 }));
    expect(errors).toHaveLength(0);
  });

  describe('category', () => {
    it('should fail when category is missing', async () => {
      const errors = await validate(makeCreateFaq({ category: undefined }));
      expect(errors.filter((e) => e.property === 'category').length).toBeGreaterThan(0);
    });

    it('should fail when category is an empty string', async () => {
      const errors = await validate(makeCreateFaq({ category: '' }));
      expect(errors.filter((e) => e.property === 'category').length).toBeGreaterThan(0);
    });
  });

  describe('question', () => {
    it('should fail when question is missing', async () => {
      const errors = await validate(makeCreateFaq({ question: undefined }));
      expect(errors.filter((e) => e.property === 'question').length).toBeGreaterThan(0);
    });

    it('should fail when question is an empty string', async () => {
      const errors = await validate(makeCreateFaq({ question: '' }));
      expect(errors.filter((e) => e.property === 'question').length).toBeGreaterThan(0);
    });
  });

  describe('answer', () => {
    it('should fail when answer is missing', async () => {
      const errors = await validate(makeCreateFaq({ answer: undefined }));
      expect(errors.filter((e) => e.property === 'answer').length).toBeGreaterThan(0);
    });

    it('should fail when answer is an empty string', async () => {
      const errors = await validate(makeCreateFaq({ answer: '' }));
      expect(errors.filter((e) => e.property === 'answer').length).toBeGreaterThan(0);
    });
  });

  describe('sortOrder', () => {
    it('should be optional', async () => {
      const errors = await validate(makeCreateFaq());
      expect(errors.filter((e) => e.property === 'sortOrder')).toHaveLength(0);
    });

    it('should fail when sortOrder is not an integer', async () => {
      const errors = await validate(makeCreateFaq({ sortOrder: 1.5 }));
      expect(errors.filter((e) => e.property === 'sortOrder').length).toBeGreaterThan(0);
    });
  });
});

// ─── UpdateFaqDto ────────────────────────────────────────────────────────────

describe('UpdateFaqDto', () => {
  it('should pass with an empty object (all fields optional)', async () => {
    const dto = plainToInstance(UpdateFaqDto, {});
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should accept isActive boolean', async () => {
    const dto = plainToInstance(UpdateFaqDto, { isActive: false });
    const errors = await validate(dto);
    expect(errors.filter((e) => e.property === 'isActive')).toHaveLength(0);
  });

  it('should accept partial updates', async () => {
    const dto = plainToInstance(UpdateFaqDto, { question: 'Updated question?' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });
});
