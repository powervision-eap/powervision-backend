import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateEmployeeDto } from './create-employee.dto';
import { EMPLOYEE_STATUS } from '@/database/entities/employee.entity';

function makeDto(overrides: Record<string, unknown> = {}): CreateEmployeeDto {
  return plainToInstance(CreateEmployeeDto, {
    accountId: 'acc-001',
    employeeNumber: 'EMP-1001',
    firstName: 'Juan',
    lastName: 'dela Cruz',
    email: 'juan.delacruz@example.com',
    hireDate: '2024-01-15',
    ...overrides,
  });
}

describe('CreateEmployeeDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(
      makeDto({
        phone: '+63912345678',
        department: 'Engineering',
        position: 'Software Engineer',
        status: 'active',
        hireDate: '2024-01-15',
        separationDate: '2026-01-15',
        emergencyContactRelationship: 'Spouse',
        sourceOfEapInfo: 'HR Orientation',
        officeLocation: 'Makati',
      }),
    );
    expect(errors).toHaveLength(0);
  });

  describe('accountId', () => {
    it('should fail when accountId is missing', async () => {
      const errors = await validate(makeDto({ accountId: undefined }));
      expect(errors.filter((e) => e.property === 'accountId').length).toBeGreaterThan(0);
    });
  });

  describe('employeeNumber', () => {
    it('should pass when employeeNumber is omitted (optional for quick registration)', async () => {
      const errors = await validate(makeDto({ employeeNumber: undefined }));
      expect(errors.filter((e) => e.property === 'employeeNumber')).toHaveLength(0);
    });

    it('should pass with an explicit employeeNumber provided', async () => {
      const errors = await validate(makeDto({ employeeNumber: 'EMP-CUSTOM001' }));
      expect(errors.filter((e) => e.property === 'employeeNumber')).toHaveLength(0);
    });

    it('should pass with only the 4 minimal required fields and accountId', async () => {
      const dto = plainToInstance(CreateEmployeeDto, {
        accountId: 'acc-001',
        firstName: 'Quick',
        lastName: 'Register',
        email: 'quick.register@example.com',
        hireDate: '2024-06-01',
        // No employeeNumber
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });
  });

  describe('firstName', () => {
    it('should fail when firstName is missing', async () => {
      const errors = await validate(makeDto({ firstName: undefined }));
      expect(errors.filter((e) => e.property === 'firstName').length).toBeGreaterThan(0);
    });
  });

  describe('lastName', () => {
    it('should fail when lastName is missing', async () => {
      const errors = await validate(makeDto({ lastName: undefined }));
      expect(errors.filter((e) => e.property === 'lastName').length).toBeGreaterThan(0);
    });
  });

  describe('email', () => {
    it('should fail when email is missing', async () => {
      const errors = await validate(makeDto({ email: undefined }));
      expect(errors.filter((e) => e.property === 'email').length).toBeGreaterThan(0);
    });

    it('should fail with an invalid email', async () => {
      const errors = await validate(makeDto({ email: 'not-an-email' }));
      expect(errors.filter((e) => e.property === 'email').length).toBeGreaterThan(0);
    });

    it('should transform email to lowercase', () => {
      const dto = makeDto({ email: 'JUAN.DELACRUZ@EXAMPLE.COM' });
      expect(dto.email).toBe('juan.delacruz@example.com');
    });

    it('should reject a subaddressed email on a non-allowed domain', async () => {
      const errors = await validate(makeDto({ email: 'juan+tag@gmail.com' }));
      expect(errors.filter((e) => e.property === 'email').length).toBeGreaterThan(0);
    });

    it('should accept a subaddressed email on the allowed domain', async () => {
      const errors = await validate(makeDto({ email: 'mikee+admin@powervisioneap.com' }));
      expect(errors.filter((e) => e.property === 'email')).toHaveLength(0);
    });
  });

  describe('status', () => {
    it('should accept all valid EMPLOYEE_STATUS values', async () => {
      for (const status of EMPLOYEE_STATUS) {
        const errors = await validate(makeDto({ status }));
        expect(errors.filter((e) => e.property === 'status')).toHaveLength(0);
      }
    });

    it('should reject invalid status values', async () => {
      const errors = await validate(makeDto({ status: 'fired' }));
      expect(errors.filter((e) => e.property === 'status').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'status')).toHaveLength(0);
    });
  });

  describe('hireDate', () => {
    it('should reject an invalid date string', async () => {
      const errors = await validate(makeDto({ hireDate: 'not-a-date' }));
      expect(errors.filter((e) => e.property === 'hireDate').length).toBeGreaterThan(0);
    });

    it('should be required', async () => {
      const errors = await validate(makeDto({ hireDate: undefined }));
      expect(errors.filter((e) => e.property === 'hireDate').length).toBeGreaterThan(0);
    });
  });

  describe('separationDate', () => {
    it('should reject an invalid date string', async () => {
      const errors = await validate(makeDto({ separationDate: 'bad-date' }));
      expect(errors.filter((e) => e.property === 'separationDate').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'separationDate')).toHaveLength(0);
    });
  });

  describe('optional fields', () => {
    const optionalFields = [
      'phone',
      'department',
      'position',
      'emergencyContactRelationship',
      'sourceOfEapInfo',
      'officeLocation',
    ];

    for (const field of optionalFields) {
      it(`${field} should be optional`, async () => {
        const errors = await validate(makeDto());
        expect(errors.filter((e) => e.property === field)).toHaveLength(0);
      });
    }
  });
});
