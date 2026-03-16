import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateReferenceItemDto } from './create-reference-item.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateReferenceItemDto {
  return plainToInstance(CreateReferenceItemDto, {
    category: 'license_type',
    value: 'lpc',
    label: 'Licensed Professional Counselor',
    ...overrides,
  });
}

describe('CreateReferenceItemDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(
      makeDto({
        description: 'A licensed counselor authorized to provide mental health services.',
        sortOrder: 0,
        isActive: true,
        isSystem: false,
        metadata: { color: '#4CAF50', icon: 'counselor' },
      }),
    );
    expect(errors).toHaveLength(0);
  });

  describe('category', () => {
    it('should fail when category is missing', async () => {
      const errors = await validate(makeDto({ category: undefined }));
      expect(errors.filter((e) => e.property === 'category').length).toBeGreaterThan(0);
    });

    it('should fail when category is an empty string', async () => {
      const errors = await validate(makeDto({ category: '' }));
      expect(errors.filter((e) => e.property === 'category').length).toBeGreaterThan(0);
    });

    it('should accept category at exactly 100 characters', async () => {
      const errors = await validate(makeDto({ category: 'c'.repeat(100) }));
      expect(errors.filter((e) => e.property === 'category')).toHaveLength(0);
    });

    it('should reject category longer than 100 characters', async () => {
      const errors = await validate(makeDto({ category: 'c'.repeat(101) }));
      expect(errors.filter((e) => e.property === 'category').length).toBeGreaterThan(0);
    });
  });

  describe('value', () => {
    it('should fail when value is missing', async () => {
      const errors = await validate(makeDto({ value: undefined }));
      expect(errors.filter((e) => e.property === 'value').length).toBeGreaterThan(0);
    });

    it('should fail when value is an empty string', async () => {
      const errors = await validate(makeDto({ value: '' }));
      expect(errors.filter((e) => e.property === 'value').length).toBeGreaterThan(0);
    });

    it('should accept value at exactly 100 characters', async () => {
      const errors = await validate(makeDto({ value: 'v'.repeat(100) }));
      expect(errors.filter((e) => e.property === 'value')).toHaveLength(0);
    });

    it('should reject value longer than 100 characters', async () => {
      const errors = await validate(makeDto({ value: 'v'.repeat(101) }));
      expect(errors.filter((e) => e.property === 'value').length).toBeGreaterThan(0);
    });
  });

  describe('label', () => {
    it('should fail when label is missing', async () => {
      const errors = await validate(makeDto({ label: undefined }));
      expect(errors.filter((e) => e.property === 'label').length).toBeGreaterThan(0);
    });

    it('should fail when label is an empty string', async () => {
      const errors = await validate(makeDto({ label: '' }));
      expect(errors.filter((e) => e.property === 'label').length).toBeGreaterThan(0);
    });

    it('should accept label at exactly 255 characters', async () => {
      const errors = await validate(makeDto({ label: 'l'.repeat(255) }));
      expect(errors.filter((e) => e.property === 'label')).toHaveLength(0);
    });

    it('should reject label longer than 255 characters', async () => {
      const errors = await validate(makeDto({ label: 'l'.repeat(256) }));
      expect(errors.filter((e) => e.property === 'label').length).toBeGreaterThan(0);
    });
  });

  describe('description', () => {
    it('should accept description at exactly 1000 characters', async () => {
      const errors = await validate(makeDto({ description: 'd'.repeat(1000) }));
      expect(errors.filter((e) => e.property === 'description')).toHaveLength(0);
    });

    it('should reject description longer than 1000 characters', async () => {
      const errors = await validate(makeDto({ description: 'd'.repeat(1001) }));
      expect(errors.filter((e) => e.property === 'description').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'description')).toHaveLength(0);
    });
  });

  describe('sortOrder', () => {
    it('should accept 0 (minimum boundary)', async () => {
      const errors = await validate(makeDto({ sortOrder: 0 }));
      expect(errors.filter((e) => e.property === 'sortOrder')).toHaveLength(0);
    });

    it('should reject -1 (below minimum)', async () => {
      const errors = await validate(makeDto({ sortOrder: -1 }));
      expect(errors.filter((e) => e.property === 'sortOrder').length).toBeGreaterThan(0);
    });

    it('should reject non-integer values', async () => {
      const errors = await validate(makeDto({ sortOrder: 1.5 }));
      expect(errors.filter((e) => e.property === 'sortOrder').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'sortOrder')).toHaveLength(0);
    });
  });

  describe('metadata', () => {
    it('should accept a valid object', async () => {
      const errors = await validate(makeDto({ metadata: { key: 'value' } }));
      expect(errors.filter((e) => e.property === 'metadata')).toHaveLength(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'metadata')).toHaveLength(0);
    });
  });

  describe('isActive', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'isActive')).toHaveLength(0);
    });
  });

  describe('isSystem', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'isSystem')).toHaveLength(0);
    });
  });
});
