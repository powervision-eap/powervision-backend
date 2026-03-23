import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { EmployeesService } from './employees.service';
import { Employee, Account } from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createEmployee } from '../../../test/utils/fixtures';
import { AuditService } from '../audit/audit.service';

describe('EmployeesService', () => {
  let service: EmployeesService;
  let module: TestingModule;
  let employeeRepo: ReturnType<typeof createMockRepository>;
  let accountRepo: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  const mockAccount = {
    id: 'acc-id',
    name: 'Test Corp',
    companyCode: 'TC001',
  };

  beforeEach(async () => {
    employeeRepo = createMockRepository();
    accountRepo = createMockRepository();
    auditService = createMockAuditService();

    // Default: account lookup succeeds
    accountRepo.findOne.mockResolvedValue(mockAccount);

    module = await Test.createTestingModule({
      providers: [
        EmployeesService,
        { provide: getRepositoryToken(Employee), useValue: employeeRepo },
        { provide: getRepositoryToken(Account), useValue: accountRepo },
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
      const saved = { id: 'new-emp-id', ...dto, companyCode: 'TC001' };

      employeeRepo.save.mockResolvedValue(saved);

      const result = await service.create(dto as any, 'actor-uuid');

      expect(employeeRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: 'acc-id',
          employeeNumber: 'EMP001',
          firstName: 'John',
          companyCode: 'TC001',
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

    it('should auto-populate companyCode from linked account on create', async () => {
      const dto = {
        accountId: 'acc-id',
        employeeNumber: 'EMP-CC',
        firstName: 'Code',
        lastName: 'Test',
        email: 'code.test@company.com',
      };
      const saved = { id: 'cc-emp-id', ...dto, companyCode: 'TC001' };
      employeeRepo.save.mockResolvedValue(saved);

      await service.create(dto as any, 'actor-uuid');

      expect(accountRepo.findOne).toHaveBeenCalledWith({ where: { id: 'acc-id' } });
      expect(employeeRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ companyCode: 'TC001' }),
      );
    });

    it('should throw NotFoundException when accountId does not match any account', async () => {
      const dto = {
        accountId: 'bad-acc-id',
        employeeNumber: 'EMP-BAD',
        firstName: 'No',
        lastName: 'Account',
        email: 'no.account@company.com',
      };
      // email check passes, employee number check passes, but account lookup fails
      employeeRepo.findOne.mockResolvedValue(null); // email check
      // (second findOne for empNum check also null)
      accountRepo.findOne.mockResolvedValue(null); // account not found

      await expect(service.create(dto as any, 'actor-uuid')).rejects.toThrow(NotFoundException);
      expect(employeeRepo.save).not.toHaveBeenCalled();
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

    it('should queue send_employee_credentials email when employee has email', async () => {
      const dto = {
        accountId: 'acc-id',
        employeeNumber: 'EMP005',
        firstName: 'Cred',
        lastName: 'Test',
        email: 'cred.test@example.com',
      };
      const saved = { id: 'cred-emp-id', ...dto };
      employeeRepo.save.mockResolvedValue(saved);

      const emailQueue = module.get(getQueueToken('email'));
      await service.create(dto as any, 'actor-uuid');

      expect(emailQueue.add).toHaveBeenCalledWith('send_employee_credentials', {
        employeeId: 'cred-emp-id',
      });
    });

    it('should NOT queue credential email when employee has no email', async () => {
      const dto = {
        accountId: 'acc-id',
        employeeNumber: 'EMP006',
        firstName: 'No',
        lastName: 'Email',
      };
      const saved = { id: 'no-email-id-2', ...dto };
      employeeRepo.save.mockResolvedValue(saved);

      const emailQueue = module.get(getQueueToken('email'));
      await service.create(dto as any, 'actor-uuid');

      expect(emailQueue.add).not.toHaveBeenCalled();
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

    it('should filter by accountId when provided (no search)', async () => {
      const employees = [createEmployee({ accountId: 'acc-xyz' })];
      employeeRepo.findAndCount.mockResolvedValue([employees, 1]);

      const result = await service.findAll(1, 20, undefined, 'acc-xyz');

      expect(result.data).toHaveLength(1);
      expect(employeeRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ accountId: 'acc-xyz' }),
        }),
      );
    });

    it('should use query builder ILIKE search when search term is provided', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      };
      employeeRepo.createQueryBuilder.mockReturnValue(qb as any);

      await service.findAll(1, 20, 'john');

      expect(employeeRepo.createQueryBuilder).toHaveBeenCalledWith('e');
      expect(qb.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('ILIKE'),
        expect.objectContaining({ term: '%john%' }),
      );
    });

    it('should apply status filter via andWhere in search path', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      };
      employeeRepo.createQueryBuilder.mockReturnValue(qb as any);

      await service.findAll(1, 20, 'john', undefined, 'active');

      expect(qb.andWhere).toHaveBeenCalledWith('e.status = :status', { status: 'active' });
    });

    it('should apply status filter via where object in non-search path', async () => {
      const employees = [createEmployee({ accountId: 'acc-xyz' })];
      employeeRepo.findAndCount.mockResolvedValue([employees, 1]);

      await service.findAll(1, 20, undefined, 'acc-xyz', 'active');

      expect(employeeRepo.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ accountId: 'acc-xyz', status: 'active' }),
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
