import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateCustomFieldDto } from './create-custom-field.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateCustomFieldDto {
  return plainToInstance(CreateCustomFieldDto, {
    accountId: '550e8400-e29b-41d4-a716-446655440000',
    formTarget: 'employee',
    label: 'Cost Center',
    fieldType: 'text',
    ...overrides,
  });
}

describe('CreateCustomFieldDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(makeDto({ isActive: true, sortOrder: 5 }));
    expect(errors).toHaveLength(0);
  });

  // ── accountId ──

  describe('accountId', () => {
    it('should fail when missing', async () => {
      const errors = await validate(makeDto({ accountId: undefined }));
      expect(errors.filter((e) => e.property === 'accountId').length).toBeGreaterThan(0);
    });

    it('should fail when empty string', async () => {
      const errors = await validate(makeDto({ accountId: '' }));
      expect(errors.filter((e) => e.property === 'accountId').length).toBeGreaterThan(0);
    });

    it('should fail when not a UUID', async () => {
      const errors = await validate(makeDto({ accountId: 'not-a-uuid' }));
      expect(errors.filter((e) => e.property === 'accountId').length).toBeGreaterThan(0);
    });

    it('should accept a valid UUID', async () => {
      const errors = await validate(makeDto({ accountId: '550e8400-e29b-41d4-a716-446655440000' }));
      expect(errors.filter((e) => e.property === 'accountId')).toHaveLength(0);
    });
  });

  // ── label ──

  describe('label', () => {
    it('should fail when missing', async () => {
      const errors = await validate(makeDto({ label: undefined }));
      expect(errors.filter((e) => e.property === 'label').length).toBeGreaterThan(0);
    });

    it('should fail when empty string', async () => {
      const errors = await validate(makeDto({ label: '' }));
      expect(errors.filter((e) => e.property === 'label').length).toBeGreaterThan(0);
    });

    it('should accept label at exactly 255 characters', async () => {
      const errors = await validate(makeDto({ label: 'x'.repeat(255) }));
      expect(errors.filter((e) => e.property === 'label')).toHaveLength(0);
    });

    it('should reject label longer than 255 characters', async () => {
      const errors = await validate(makeDto({ label: 'x'.repeat(256) }));
      expect(errors.filter((e) => e.property === 'label').length).toBeGreaterThan(0);
    });
  });

  // ── fieldType ──

  describe('fieldType', () => {
    it('should accept "text"', async () => {
      const errors = await validate(makeDto({ fieldType: 'text' }));
      expect(errors.filter((e) => e.property === 'fieldType')).toHaveLength(0);
    });

    it('should accept "select"', async () => {
      const errors = await validate(makeDto({ fieldType: 'select' }));
      expect(errors.filter((e) => e.property === 'fieldType')).toHaveLength(0);
    });

    it('should reject invalid fieldType', async () => {
      const errors = await validate(makeDto({ fieldType: 'number' }));
      expect(errors.filter((e) => e.property === 'fieldType').length).toBeGreaterThan(0);
    });

    it('should reject empty fieldType', async () => {
      const errors = await validate(makeDto({ fieldType: '' }));
      expect(errors.filter((e) => e.property === 'fieldType').length).toBeGreaterThan(0);
    });
  });

  // ── formTarget ──

  describe('formTarget', () => {
    it('should fail when missing', async () => {
      const errors = await validate(makeDto({ formTarget: undefined }));
      expect(errors.filter((e) => e.property === 'formTarget').length).toBeGreaterThan(0);
    });

    it('should fail when empty', async () => {
      const errors = await validate(makeDto({ formTarget: '' }));
      expect(errors.filter((e) => e.property === 'formTarget').length).toBeGreaterThan(0);
    });

    it('should accept "employee"', async () => {
      const errors = await validate(makeDto({ formTarget: 'employee' }));
      expect(errors.filter((e) => e.property === 'formTarget')).toHaveLength(0);
    });

    it('should accept any non-empty string (extensible)', async () => {
      const errors = await validate(makeDto({ formTarget: 'provider' }));
      expect(errors.filter((e) => e.property === 'formTarget')).toHaveLength(0);
    });

    it('should reject formTarget longer than 50 characters', async () => {
      const errors = await validate(makeDto({ formTarget: 'x'.repeat(51) }));
      expect(errors.filter((e) => e.property === 'formTarget').length).toBeGreaterThan(0);
    });
  });

  // ── sortOrder ──

  describe('sortOrder', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'sortOrder')).toHaveLength(0);
    });

    it('should accept 0', async () => {
      const errors = await validate(makeDto({ sortOrder: 0 }));
      expect(errors.filter((e) => e.property === 'sortOrder')).toHaveLength(0);
    });

    it('should reject negative values', async () => {
      const errors = await validate(makeDto({ sortOrder: -1 }));
      expect(errors.filter((e) => e.property === 'sortOrder').length).toBeGreaterThan(0);
    });

    it('should reject non-integer values', async () => {
      const errors = await validate(makeDto({ sortOrder: 1.5 }));
      expect(errors.filter((e) => e.property === 'sortOrder').length).toBeGreaterThan(0);
    });
  });

  // ── isActive ──

  describe('isActive', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'isActive')).toHaveLength(0);
    });

    it('should accept true', async () => {
      const errors = await validate(makeDto({ isActive: true }));
      expect(errors.filter((e) => e.property === 'isActive')).toHaveLength(0);
    });

    it('should accept false', async () => {
      const errors = await validate(makeDto({ isActive: false }));
      expect(errors.filter((e) => e.property === 'isActive')).toHaveLength(0);
    });

    it('should reject non-boolean', async () => {
      const errors = await validate(makeDto({ isActive: 'yes' }));
      expect(errors.filter((e) => e.property === 'isActive').length).toBeGreaterThan(0);
    });
  });
});
