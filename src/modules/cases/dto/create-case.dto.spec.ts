import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateCaseDto } from './create-case.dto';
import { CASE_STATUS, CASE_PRIORITY } from '@/database/entities/case.entity';

function makeDto(overrides: Record<string, unknown> = {}): CreateCaseDto {
  return plainToInstance(CreateCaseDto, {
    employeeId: 'emp-001',
    accountId: 'acc-001',
    problemCategoryId: 'cat-001',
    ...overrides,
  });
}

describe('CreateCaseDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(
      makeDto({
        providerId: 'prov-001',
        problemSubcategoryId: 'sub-001',
        status: 'open',
        priority: 'normal',
        notes: 'Initial intake notes',
      }),
    );
    expect(errors).toHaveLength(0);
  });

  describe('employeeId', () => {
    it('should fail when employeeId is missing', async () => {
      const errors = await validate(makeDto({ employeeId: undefined }));
      expect(errors.filter((e) => e.property === 'employeeId').length).toBeGreaterThan(0);
    });
  });

  describe('accountId', () => {
    it('should fail when accountId is missing', async () => {
      const errors = await validate(makeDto({ accountId: undefined }));
      expect(errors.filter((e) => e.property === 'accountId').length).toBeGreaterThan(0);
    });
  });

  describe('problemCategoryId', () => {
    it('should fail when problemCategoryId is missing', async () => {
      const errors = await validate(makeDto({ problemCategoryId: undefined }));
      expect(errors.filter((e) => e.property === 'problemCategoryId').length).toBeGreaterThan(0);
    });
  });

  describe('status', () => {
    it('should accept all valid CASE_STATUS values', async () => {
      for (const status of CASE_STATUS) {
        const errors = await validate(makeDto({ status }));
        expect(errors.filter((e) => e.property === 'status')).toHaveLength(0);
      }
    });

    it('should reject invalid status values', async () => {
      const errors = await validate(makeDto({ status: 'pending' }));
      expect(errors.filter((e) => e.property === 'status').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'status')).toHaveLength(0);
    });
  });

  describe('priority', () => {
    it('should accept all valid CASE_PRIORITY values', async () => {
      for (const priority of CASE_PRIORITY) {
        const errors = await validate(makeDto({ priority }));
        expect(errors.filter((e) => e.property === 'priority')).toHaveLength(0);
      }
    });

    it('should reject invalid priority values', async () => {
      const errors = await validate(makeDto({ priority: 'critical' }));
      expect(errors.filter((e) => e.property === 'priority').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'priority')).toHaveLength(0);
    });
  });

  describe('optional fields', () => {
    it('providerId should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'providerId')).toHaveLength(0);
    });

    it('problemSubcategoryId should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'problemSubcategoryId')).toHaveLength(0);
    });

    it('notes should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'notes')).toHaveLength(0);
    });
  });
});
