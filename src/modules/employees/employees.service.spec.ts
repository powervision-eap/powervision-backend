import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { EmployeesService } from './employees.service';
import { Employee } from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createEmployee } from '../../../test/utils/fixtures';
import { AuditService } from '../audit/audit.service';

describe('EmployeesService', () => {
  let service: EmployeesService;
  let employeeRepo: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    employeeRepo = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmployeesService,
        { provide: getRepositoryToken(Employee), useValue: employeeRepo },
        { provide: getQueueToken('email'), useValue: { add: jest.fn() } },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<EmployeesService>(EmployeesService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a new employee and log audit', async () => {
      const dto = {
        accountId: 'acc-id',
        employeeNumber: 'EMP001',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@test.com',
        phone: '+639170000001',
        department: 'Engineering',
        position: 'Developer',
      };
      const saved = { id: 'new-emp-id', ...dto };

      employeeRepo.save.mockResolvedValue(saved);

      const result = await service.create(dto as any, 'actor-uuid');

      expect(employeeRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'acc-id',
          employeeNumber: 'EMP001',
          firstName: 'John',
          createdBy: 'actor-uuid',
        }),
      );
      expect(employeeRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'employee',
          entityId: 'new-emp-id',
          actorId: 'actor-uuid',
        }),
      );
      expect(result.id).toBe('new-emp-id');
    });

    it('should create employee with separated status', async () => {
      const dto = {
        accountId: 'acc-id',
        employeeNumber: 'EMP002',
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane.smith@test.com',
        status: 'separated',
      };
      const saved = { id: 'separated-emp-id', ...dto };

      employeeRepo.save.mockResolvedValue(saved);

      const result = await service.create(dto as any, 'actor-uuid');

      expect(employeeRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'acc-id',
          status: 'separated',
          createdBy: 'actor-uuid',
        }),
      );
      expect(result.id).toBe('separated-emp-id');
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should throw ConflictException when email already exists (active employee)', async () => {
      const dto = {
        accountId: 'acc-id',
        employeeNumber: 'EMP003',
        firstName: 'Alice',
        lastName: 'Test',
        email: 'duplicate@example.com',
      };

      // First findOne call (email check) returns an existing employee
      employeeRepo.findOne.mockResolvedValueOnce({
        id: 'existing-id',
        email: 'duplicate@example.com',
      });

      await expect(service.create(dto as any, 'actor-uuid')).rejects.toThrow(
        new ConflictException('An employee with this email address already exists'),
      );

      expect(employeeRepo.save).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });

    it('should throw ConflictException when employeeNumber already exists in same account', async () => {
      const dto = {
        accountId: 'acc-id',
        employeeNumber: 'EMP001',
        firstName: 'Bob',
        lastName: 'Dup',
        email: 'bob.dup@example.com',
      };

      // First findOne call (email check) → null (no email conflict)
      employeeRepo.findOne.mockResolvedValueOnce(null);
      // Second findOne call (employeeNumber+accountId check) → existing employee
      employeeRepo.findOne.mockResolvedValueOnce({
        id: 'existing-id',
        employeeNumber: 'EMP001',
        accountId: 'acc-id',
      });

      await expect(service.create(dto as any, 'actor-uuid')).rejects.toThrow(
        new ConflictException('This employee ID is already used in this company'),
      );

      expect(employeeRepo.save).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });

    it('should skip email duplicate check when email is not provided', async () => {
      const dto = {
        accountId: 'acc-id',
        employeeNumber: 'EMP004',
        firstName: 'No',
        lastName: 'Email',
      };
      const saved = { id: 'no-email-id', ...dto };

      employeeRepo.save.mockResolvedValue(saved);

      const result = await service.create(dto as any, 'actor-uuid');

      // Only the employee number findOne should be called (once), not email check
      expect(employeeRepo.findOne).toHaveBeenCalledTimes(1);
      expect(result.id).toBe('no-email-id');
    });
  });

  describe('findAll', () => {
    it('should return paginated employees excluding deleted', async () => {
      const employees = [createEmployee(), createEmployee()];
      employeeRepo.findAndCount.mockResolvedValue([employees, 2]);

      const result = await service.findAll(1, 20);

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
      expect(employeeRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: expect.anything() }),
          skip: 0,
          take: 20,
        }),
      );
    });

    it('should handle page 2 correctly', async () => {
      employeeRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(2, 20);

      expect(employeeRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 20,
        }),
      );
    });

    it('should use default pagination if not provided', async () => {
      employeeRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll();

      expect(employeeRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 20,
        }),
      );
    });
  });

  describe('findById', () => {
    it('should return employee by ID', async () => {
      const employee = createEmployee({ id: 'test-id' });
      employeeRepo.findOne.mockResolvedValue(employee);

      const result = await service.findById('test-id');

      expect(result.id).toBe('test-id');
      expect(employeeRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'test-id' }),
        }),
      );
    });

    it('should throw NotFoundException if employee not found', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(service.findById('missing-id')).rejects.toThrow(NotFoundException);
      expect(employeeRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'missing-id' }),
        }),
      );
    });
  });

  describe('findByAccountId', () => {
    it('should return paginated employees for specific account', async () => {
      const employees = [
        createEmployee({ accountId: 'acc-id' }),
        createEmployee({ accountId: 'acc-id' }),
      ];
      employeeRepo.findAndCount.mockResolvedValue([employees, 2]);

      const result = await service.findByAccountId('acc-id', 1, 20);

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
      expect(employeeRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ accountId: 'acc-id' }),
          skip: 0,
          take: 20,
        }),
      );
    });

    it('should use default pagination if not provided', async () => {
      employeeRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findByAccountId('acc-id');

      expect(employeeRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 20,
        }),
      );
    });

    it('should return empty result if account has no employees', async () => {
      employeeRepo.findAndCount.mockResolvedValue([[], 0]);

      const result = await service.findByAccountId('empty-acc-id');

      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
    });
  });

  describe('findPending', () => {
    it('should return paginated pending employees', async () => {
      const employees = [
        createEmployee({ status: 'pending' }),
        createEmployee({ status: 'pending' }),
      ];
      employeeRepo.findAndCount.mockResolvedValue([employees, 2]);

      const result = await service.findPending(1, 20);

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
      expect(employeeRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: 'pending' }),
          skip: 0,
          take: 20,
        }),
      );
    });

    it('should order by createdAt ASC (oldest first)', async () => {
      employeeRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findPending();

      expect(employeeRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          order: { createdAt: 'ASC' },
        }),
      );
    });

    it('should use default pagination if not provided', async () => {
      employeeRepo.findAndCount.mockResolvedValue([[], 0]);

      await service.findPending();

      expect(employeeRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 20,
        }),
      );
    });
  });

  describe('update', () => {
    it('should update employee and log audit', async () => {
      const existing = createEmployee({ id: 'update-id', firstName: 'John' });
      employeeRepo.findOne.mockResolvedValue(existing);
      employeeRepo.save.mockResolvedValue({ ...existing, firstName: 'Jane' });

      const result = await service.update('update-id', { firstName: 'Jane' } as any, 'actor-uuid');

      expect(result.firstName).toBe('Jane');
      expect(employeeRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          firstName: 'Jane',
          updatedBy: 'actor-uuid',
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'employee',
          entityId: 'update-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should throw NotFoundException if employee does not exist', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(
        service.update('missing', { firstName: 'Test' } as any, 'actor'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should normalize email to lowercase on update', async () => {
      const existing = createEmployee({ id: 'update-id', email: 'old@test.com' });
      employeeRepo.findOne.mockResolvedValue(existing);
      employeeRepo.save.mockResolvedValue({
        ...existing,
        email: 'new@test.com',
        updatedBy: 'actor-uuid',
      });

      await service.update('update-id', { email: '  NEW@Test.COM  ' } as any, 'actor-uuid');

      expect(employeeRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'new@test.com', updatedBy: 'actor-uuid' }),
      );
    });

    it('should throw ConflictException when another employee holds the same email', async () => {
      const target = createEmployee({ id: 'update-id', email: 'old@test.com' });
      const other = createEmployee({ id: 'other-id', email: 'taken@test.com' });
      // findById (1st findOne) → target employee
      employeeRepo.findOne.mockResolvedValueOnce(target);
      // email conflict check (2nd findOne) → a *different* employee owns that email
      employeeRepo.findOne.mockResolvedValueOnce(other);

      await expect(
        service.update('update-id', { email: 'taken@test.com' } as any, 'actor-uuid'),
      ).rejects.toThrow(ConflictException);
    });

    it('should not throw when updating to own email (self-exclusion)', async () => {
      const target = createEmployee({ id: 'update-id', email: 'same@test.com' });
      // findById (1st findOne) → target employee
      employeeRepo.findOne.mockResolvedValueOnce(target);
      // email conflict check (2nd findOne) → same employee (same id) — self-exclusion applies
      employeeRepo.findOne.mockResolvedValueOnce(target);
      employeeRepo.save.mockResolvedValueOnce({ ...target, updatedBy: 'actor-uuid' });

      await expect(
        service.update('update-id', { email: 'same@test.com' } as any, 'actor-uuid'),
      ).resolves.not.toThrow();
    });
  });

  describe('approve', () => {
    it('should approve pending employee and log audit', async () => {
      const pending = createEmployee({ id: 'pending-id', status: 'pending' });
      employeeRepo.findOne.mockResolvedValue(pending);
      const approved = {
        ...pending,
        status: 'active',
        approvedAt: new Date(),
        approvedBy: 'actor-uuid',
      };
      employeeRepo.save.mockResolvedValue(approved);

      const result = await service.approve('pending-id', 'actor-uuid');

      expect(result.status).toBe('active');
      expect(result.approvedAt).toBeDefined();
      expect(result.approvedBy).toBe('actor-uuid');
      expect(employeeRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'active',
          approvedBy: 'actor-uuid',
          updatedBy: 'actor-uuid',
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'employee',
          entityId: 'pending-id',
          actorId: 'actor-uuid',
          oldValue: { status: 'pending' },
        }),
      );
    });

    it('should throw NotFoundException if employee is already approved', async () => {
      const active = createEmployee({ id: 'active-id', status: 'active' });
      employeeRepo.findOne.mockResolvedValue(active);

      await expect(service.approve('active-id', 'actor-uuid')).rejects.toThrow(NotFoundException);
      expect(employeeRepo.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if employee does not exist', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(service.approve('missing', 'actor')).rejects.toThrow(NotFoundException);
    });

    it('should set all required approval fields', async () => {
      const pending = createEmployee({ id: 'pending-id', status: 'pending' });
      employeeRepo.findOne.mockResolvedValue(pending);
      employeeRepo.save.mockImplementation((emp) => Promise.resolve(emp));

      await service.approve('pending-id', 'actor-uuid');

      expect(employeeRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'active',
          approvedAt: expect.any(Date),
          approvedBy: 'actor-uuid',
          updatedBy: 'actor-uuid',
        }),
      );
    });
  });

  describe('getCountsByAccount', () => {
    function makeQb(rows: { status: string; count: string }[]) {
      const qb = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue(rows),
      };

      employeeRepo.createQueryBuilder.mockReturnValue(qb as any);
      return qb;
    }

    it('should return correct counts for mixed-status employees', async () => {
      const mockRows = [
        { status: 'active', count: '10' },
        { status: 'separated', count: '3' },
        { status: 'inactive', count: '1' },
        { status: 'pending', count: '2' },
      ];
      const qb = makeQb(mockRows);

      const result = await service.getCountsByAccount('acc-uuid');

      expect(result).toEqual({
        active: 10,
        separated: 3,
        inactive: 1,
        pending: 2,
        total: 16,
      });
      expect(employeeRepo.createQueryBuilder).toHaveBeenCalledWith('e');
      expect(qb.where).toHaveBeenCalledWith('e.account_id = :accountId', { accountId: 'acc-uuid' });
      expect(qb.andWhere).toHaveBeenCalledWith('e.deleted_at IS NULL');
      expect(qb.groupBy).toHaveBeenCalledWith('e.status');
    });

    it('should return all zeros when account has no employees', async () => {
      makeQb([]);

      const result = await service.getCountsByAccount('empty-acc-uuid');

      expect(result).toEqual({
        active: 0,
        separated: 0,
        inactive: 0,
        pending: 0,
        total: 0,
      });
    });

    it('should exclude soft-deleted employees (uses deleted_at IS NULL)', async () => {
      const qb = makeQb([{ status: 'active', count: '5' }]);

      await service.getCountsByAccount('acc-uuid');

      expect(qb.andWhere).toHaveBeenCalledWith('e.deleted_at IS NULL');
    });

    it('should return partial counts when only some statuses are present', async () => {
      makeQb([{ status: 'active', count: '7' }]);

      const result = await service.getCountsByAccount('partial-acc-uuid');

      expect(result).toEqual({
        active: 7,
        separated: 0,
        inactive: 0,
        pending: 0,
        total: 7,
      });
    });
  });

  describe('softDelete', () => {
    it('should soft-delete employee and log audit', async () => {
      const employee = createEmployee({ id: 'del-id' });
      employeeRepo.findOne.mockResolvedValue(employee);

      await service.softDelete('del-id', 'actor-uuid');

      expect(employeeRepo.softDelete).toHaveBeenCalledWith('del-id');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'DELETE',
          entityType: 'employee',
          entityId: 'del-id',
          actorId: 'actor-uuid',
        }),
      );
    });

    it('should throw NotFoundException if employee does not exist', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(service.softDelete('missing', 'actor')).rejects.toThrow(NotFoundException);
      expect(employeeRepo.softDelete).not.toHaveBeenCalled();
    });
  });
});
