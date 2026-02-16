import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { HotlineService } from './hotline.service';
import { HotlineLog, Employee, Case, Session, Provider } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import {
  createEmployee,
  createCase,
  createSession,
  createProvider,
} from '../../../test/utils/fixtures';

describe('HotlineService', () => {
  let service: HotlineService;
  let hotlineRepository: ReturnType<typeof createMockRepository>;
  let employeeRepository: ReturnType<typeof createMockRepository>;
  let caseRepository: ReturnType<typeof createMockRepository>;
  let sessionRepository: ReturnType<typeof createMockRepository>;
  let providerRepository: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  const mockHotlineLog = {
    id: 'hotline-uuid',
    accountId: 'account-uuid',
    callerId: 'employee-uuid',
    receivedBy: 'consultant-uuid',
    callDate: new Date('2025-06-15T10:00:00Z'),
    callType: 'inquiry',
    summary: 'Test hotline call',
    isLateLog: false,
    caseId: null,
    createdBy: 'actor-uuid',
    updatedBy: null,
    deletedAt: null,
  };

  const actorId = 'actor-uuid';

  beforeEach(async () => {
    hotlineRepository = createMockRepository();
    employeeRepository = createMockRepository();
    caseRepository = createMockRepository();
    sessionRepository = createMockRepository();
    providerRepository = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HotlineService,
        { provide: getRepositoryToken(HotlineLog), useValue: hotlineRepository },
        { provide: getRepositoryToken(Employee), useValue: employeeRepository },
        { provide: getRepositoryToken(Case), useValue: caseRepository },
        { provide: getRepositoryToken(Session), useValue: sessionRepository },
        { provide: getRepositoryToken(Provider), useValue: providerRepository },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<HotlineService>(HotlineService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a hotline log with receivedBy and createdBy set to actorId', async () => {
      const dto = {
        accountId: 'account-uuid',
        callerId: 'employee-uuid',
        callerName: 'John Doe',
        callType: 'information' as const,
        summary: 'Test call',
        receivedBy: actorId,
      };

      hotlineRepository.save.mockResolvedValue({ id: 'hotline-uuid', ...dto, createdBy: actorId });

      const result = await service.create(dto, actorId);

      expect(hotlineRepository.create).toHaveBeenCalledWith({
        ...dto,
        receivedBy: actorId,
        createdBy: actorId,
      });
      expect(hotlineRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'hotline_log',
        entityId: 'hotline-uuid',
        actorId,
        newValue: expect.objectContaining({ id: 'hotline-uuid' }),
      });
      expect(result.id).toBe('hotline-uuid');
    });
  });

  describe('findAll', () => {
    it('should return paginated hotline logs', async () => {
      hotlineRepository.findAndCount.mockResolvedValue([[mockHotlineLog], 1]);

      const result = await service.findAll(1, 20);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
    });

    it('should handle page 2 with correct offset', async () => {
      hotlineRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(2, 20);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 20 }),
      );
    });

    it('should use default page 1 when page is undefined', async () => {
      hotlineRepository.findAndCount.mockResolvedValue([[mockHotlineLog], 1]);

      const result = await service.findAll(undefined, 20);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 0, // (1-1)*20 = 0
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.page).toBe(1);
    });

    it('should use default limit 20 when limit is undefined', async () => {
      hotlineRepository.findAndCount.mockResolvedValue([[mockHotlineLog], 1]);

      const result = await service.findAll(1, undefined);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.limit).toBe(20);
    });
  });

  describe('findById', () => {
    it('should return a hotline log by id', async () => {
      hotlineRepository.findOne.mockResolvedValue(mockHotlineLog);

      const result = await service.findById('hotline-uuid');

      expect(hotlineRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'hotline-uuid', deletedAt: IsNull() },
      });
      expect(result).toEqual(mockHotlineLog);
    });

    it('should throw NotFoundException if hotline log not found', async () => {
      hotlineRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('invalid-uuid')).rejects.toThrow(NotFoundException);
      await expect(service.findById('invalid-uuid')).rejects.toThrow(
        'Hotline log invalid-uuid not found',
      );
    });
  });

  describe('findByAccountId', () => {
    it('should return paginated hotline logs for an account', async () => {
      hotlineRepository.findAndCount.mockResolvedValue([[mockHotlineLog], 1]);

      const result = await service.findByAccountId('account-uuid', 1, 20);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { accountId: 'account-uuid', deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
    });

    it('should use default page 1 when page is undefined', async () => {
      hotlineRepository.findAndCount.mockResolvedValue([[mockHotlineLog], 1]);

      const result = await service.findByAccountId('account-uuid', undefined, 20);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { accountId: 'account-uuid', deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.page).toBe(1);
    });

    it('should use default limit 20 when limit is undefined', async () => {
      hotlineRepository.findAndCount.mockResolvedValue([[mockHotlineLog], 1]);

      const result = await service.findByAccountId('account-uuid', 1, undefined);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { accountId: 'account-uuid', deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.limit).toBe(20);
    });
  });

  describe('update', () => {
    it('should update a hotline log and log audit', async () => {
      const dto = { summary: 'Updated summary' };
      hotlineRepository.findOne.mockResolvedValue(mockHotlineLog);
      hotlineRepository.save.mockResolvedValue({ ...mockHotlineLog, ...dto, updatedBy: actorId });

      const result = await service.update('hotline-uuid', dto, actorId);

      expect(hotlineRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ ...dto, updatedBy: actorId }),
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'hotline_log',
        entityId: 'hotline-uuid',
        actorId,
        oldValue: mockHotlineLog,
        newValue: expect.objectContaining(dto),
      });
      expect(result.summary).toBe('Updated summary');
    });

    it('should throw NotFoundException if hotline log not found', async () => {
      hotlineRepository.findOne.mockResolvedValue(null);

      await expect(service.update('invalid-uuid', {}, actorId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('softDelete', () => {
    it('should soft delete a hotline log and log audit', async () => {
      hotlineRepository.findOne.mockResolvedValue(mockHotlineLog);

      await service.softDelete('hotline-uuid', actorId);

      expect(hotlineRepository.softDelete).toHaveBeenCalledWith('hotline-uuid');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'hotline_log',
        entityId: 'hotline-uuid',
        actorId,
        oldValue: mockHotlineLog,
      });
    });

    it('should throw NotFoundException if hotline log not found', async () => {
      hotlineRepository.findOne.mockResolvedValue(null);

      await expect(service.softDelete('invalid-uuid', actorId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('lookupEmployee', () => {
    it('should search employees by firstName using ILike', async () => {
      const employee = createEmployee({ firstName: 'John' });
      employeeRepository.find.mockResolvedValue([employee]);

      const result = await service.lookupEmployee('john');

      expect(employeeRepository.find).toHaveBeenCalledWith({
        where: [
          { firstName: expect.anything(), deletedAt: IsNull() },
          { lastName: expect.anything(), deletedAt: IsNull() },
          { employeeNumber: expect.anything(), deletedAt: IsNull() },
          { companyCode: expect.anything(), deletedAt: IsNull() },
        ],
        take: 20,
        order: { lastName: 'ASC', firstName: 'ASC' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].firstName).toBe('John');
    });

    it('should search employees by lastName', async () => {
      const employee = createEmployee({ lastName: 'Smith' });
      employeeRepository.find.mockResolvedValue([employee]);

      const result = await service.lookupEmployee('smith');

      expect(result).toHaveLength(1);
      expect(result[0].lastName).toBe('Smith');
    });

    it('should search employees by employeeNumber', async () => {
      const employee = createEmployee({ employeeNumber: 'EMP001' });
      employeeRepository.find.mockResolvedValue([employee]);

      const result = await service.lookupEmployee('EMP001');

      expect(result).toHaveLength(1);
      expect(result[0].employeeNumber).toBe('EMP001');
    });

    it('should search employees by companyCode', async () => {
      const employee = createEmployee({ companyCode: 'COMP001' });
      employeeRepository.find.mockResolvedValue([employee]);

      const result = await service.lookupEmployee('COMP001');

      expect(result).toHaveLength(1);
      expect(result[0].companyCode).toBe('COMP001');
    });

    it('should return empty array if no matches', async () => {
      employeeRepository.find.mockResolvedValue([]);

      const result = await service.lookupEmployee('nonexistent');

      expect(result).toHaveLength(0);
    });

    it('should limit results to 20 employees', async () => {
      const employees = Array.from({ length: 30 }, (_, i) =>
        createEmployee({ firstName: `Employee${i}` }),
      );
      employeeRepository.find.mockResolvedValue(employees.slice(0, 20));

      const result = await service.lookupEmployee('Employee');

      expect(employeeRepository.find).toHaveBeenCalledWith(expect.objectContaining({ take: 20 }));
      expect(result.length).toBeLessThanOrEqual(20);
    });
  });

  describe('getCallHistory', () => {
    it('should return paginated call history with case relations', async () => {
      const logs = [{ ...mockHotlineLog, case: createCase() }];
      hotlineRepository.findAndCount.mockResolvedValue([logs, 1]);

      const result = await service.getCallHistory('employee-uuid', 1, 20);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { callerId: 'employee-uuid', deletedAt: IsNull() },
        relations: ['case'],
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toHaveLength(1);
      expect(result.data[0]).toHaveProperty('case');
    });

    it('should use default page 1 when page is undefined', async () => {
      const logs = [{ ...mockHotlineLog, case: createCase() }];
      hotlineRepository.findAndCount.mockResolvedValue([logs, 1]);

      const result = await service.getCallHistory('employee-uuid', undefined, 20);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { callerId: 'employee-uuid', deletedAt: IsNull() },
        relations: ['case'],
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.page).toBe(1);
    });

    it('should use default limit 20 when limit is undefined', async () => {
      const logs = [{ ...mockHotlineLog, case: createCase() }];
      hotlineRepository.findAndCount.mockResolvedValue([logs, 1]);

      const result = await service.getCallHistory('employee-uuid', 1, undefined);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { callerId: 'employee-uuid', deletedAt: IsNull() },
        relations: ['case'],
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.limit).toBe(20);
    });
  });

  describe('quickRegister', () => {
    it('should create employee with status active and log audit', async () => {
      const data = {
        accountId: 'account-uuid',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        phone: '+639170000001',
        employeeNumber: 'EMP001',
      };
      const employee = createEmployee({ ...data, status: 'active' });
      employeeRepository.save.mockResolvedValue(employee);

      const result = await service.quickRegister(data, actorId);

      expect(employeeRepository.create).toHaveBeenCalledWith({
        ...data,
        status: 'active',
        createdBy: actorId,
      });
      expect(employeeRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'employee',
        entityId: employee.id,
        actorId,
        newValue: employee,
      });
      expect(result.status).toBe('active');
    });
  });

  describe('linkCase', () => {
    it('should link hotline log to case and log audit', async () => {
      const caseEntity = createCase({ id: 'case-uuid' });
      hotlineRepository.findOne.mockResolvedValue(mockHotlineLog);
      caseRepository.findOne.mockResolvedValue(caseEntity);
      hotlineRepository.save.mockResolvedValue({
        ...mockHotlineLog,
        caseId: 'case-uuid',
        updatedBy: actorId,
      });

      const result = await service.linkCase('hotline-uuid', 'case-uuid', actorId);

      expect(caseRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'case-uuid', deletedAt: IsNull() },
      });
      expect(hotlineRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ caseId: 'case-uuid', updatedBy: actorId }),
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'hotline_log',
        entityId: 'hotline-uuid',
        actorId,
        newValue: { caseId: 'case-uuid' },
      });
      expect(result.caseId).toBe('case-uuid');
    });

    it('should throw NotFoundException if case not found', async () => {
      hotlineRepository.findOne.mockResolvedValue(mockHotlineLog);
      caseRepository.findOne.mockResolvedValue(null);

      await expect(service.linkCase('hotline-uuid', 'invalid-case', actorId)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.linkCase('hotline-uuid', 'invalid-case', actorId)).rejects.toThrow(
        'Case invalid-case not found',
      );
    });

    it('should throw NotFoundException if hotline log not found', async () => {
      hotlineRepository.findOne.mockResolvedValue(null);

      await expect(service.linkCase('invalid-hotline', 'case-uuid', actorId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('bookSession', () => {
    it('should book session and link hotline to case if not linked', async () => {
      const data = {
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        scheduledAt: '2025-06-20T10:00:00Z',
        sessionType: 'face_to_face',
      };
      const provider = createProvider({ id: 'provider-uuid' });
      const hotlineLogUnlinked = { ...mockHotlineLog, caseId: null };

      hotlineRepository.findOne.mockResolvedValue(hotlineLogUnlinked);
      providerRepository.findOne.mockResolvedValue(provider);
      sessionRepository.findOne.mockResolvedValue(null); // No previous sessions
      sessionRepository.save.mockResolvedValue({
        id: 'session-uuid',
        ...data,
        sessionNumber: 1,
        status: 'scheduled',
        createdBy: actorId,
      });
      hotlineRepository.save.mockResolvedValue({ ...hotlineLogUnlinked, caseId: 'case-uuid' });

      const result = await service.bookSession('hotline-uuid', data, actorId);

      expect(providerRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'provider-uuid', deletedAt: IsNull() },
      });
      expect(sessionRepository.findOne).toHaveBeenCalledWith({
        where: { caseId: 'case-uuid', deletedAt: IsNull() },
        order: { sessionNumber: 'DESC' },
      });
      expect(sessionRepository.create).toHaveBeenCalledWith({
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        sessionNumber: 1,
        scheduledAt: new Date(data.scheduledAt),
        sessionType: 'face_to_face',
        status: 'scheduled',
        createdBy: actorId,
      });
      expect(hotlineRepository.save).toHaveBeenCalledTimes(1); // Link hotline to case
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'session',
        entityId: 'session-uuid',
        actorId,
        newValue: expect.objectContaining({ id: 'session-uuid' }),
      });
      expect(result.sessionNumber).toBe(1);
    });

    it('should increment session number based on last session', async () => {
      const data = {
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        scheduledAt: '2025-06-20T10:00:00Z',
      };
      const provider = createProvider({ id: 'provider-uuid' });
      const lastSession = createSession({ sessionNumber: 3 });

      hotlineRepository.findOne.mockResolvedValue({ ...mockHotlineLog, caseId: 'case-uuid' });
      providerRepository.findOne.mockResolvedValue(provider);
      sessionRepository.findOne.mockResolvedValue(lastSession);
      sessionRepository.save.mockResolvedValue({
        id: 'session-uuid',
        ...data,
        sessionNumber: 4,
        status: 'scheduled',
        createdBy: actorId,
      });

      const result = await service.bookSession('hotline-uuid', data, actorId);

      expect(sessionRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ sessionNumber: 4 }),
      );
      expect(result.sessionNumber).toBe(4);
    });

    it('should not link hotline to case if already linked', async () => {
      const data = {
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        scheduledAt: '2025-06-20T10:00:00Z',
      };
      const provider = createProvider({ id: 'provider-uuid' });
      const hotlineLogLinked = { ...mockHotlineLog, caseId: 'case-uuid' };

      hotlineRepository.findOne.mockResolvedValue(hotlineLogLinked);
      providerRepository.findOne.mockResolvedValue(provider);
      sessionRepository.findOne.mockResolvedValue(null);
      sessionRepository.save.mockResolvedValue({
        id: 'session-uuid',
        ...data,
        sessionNumber: 1,
        status: 'scheduled',
        createdBy: actorId,
      });

      await service.bookSession('hotline-uuid', data, actorId);

      expect(hotlineRepository.save).not.toHaveBeenCalled(); // Already linked
    });

    it('should throw NotFoundException if provider not found', async () => {
      const data = {
        caseId: 'case-uuid',
        providerId: 'invalid-provider',
        scheduledAt: '2025-06-20T10:00:00Z',
      };

      hotlineRepository.findOne.mockResolvedValue(mockHotlineLog);
      providerRepository.findOne.mockResolvedValue(null);

      await expect(service.bookSession('hotline-uuid', data, actorId)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.bookSession('hotline-uuid', data, actorId)).rejects.toThrow(
        'Provider invalid-provider not found',
      );
    });

    it('should throw NotFoundException if hotline log not found', async () => {
      const data = {
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        scheduledAt: '2025-06-20T10:00:00Z',
      };

      hotlineRepository.findOne.mockResolvedValue(null);

      await expect(service.bookSession('invalid-hotline', data, actorId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should handle session without sessionType', async () => {
      const data = {
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        scheduledAt: '2025-06-20T10:00:00Z',
      };
      const provider = createProvider({ id: 'provider-uuid' });

      hotlineRepository.findOne.mockResolvedValue(mockHotlineLog);
      providerRepository.findOne.mockResolvedValue(provider);
      sessionRepository.findOne.mockResolvedValue(null);
      sessionRepository.save.mockResolvedValue({
        id: 'session-uuid',
        ...data,
        sessionType: null,
        sessionNumber: 1,
        status: 'scheduled',
        createdBy: actorId,
      });

      const result = await service.bookSession('hotline-uuid', data, actorId);

      expect(sessionRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ sessionType: null }),
      );
      expect(result.sessionType).toBeNull();
    });
  });

  describe('getLateLogs', () => {
    it('should return paginated late logs', async () => {
      const lateLogs = [{ ...mockHotlineLog, isLateLog: true }];
      hotlineRepository.findAndCount.mockResolvedValue([lateLogs, 1]);

      const result = await service.getLateLogs(1, 20);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { isLateLog: true, deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toHaveLength(1);
      expect(result.data[0].isLateLog).toBe(true);
    });

    it('should handle pagination correctly', async () => {
      hotlineRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.getLateLogs(3, 10);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 10 }),
      );
    });

    it('should use default page 1 when page is undefined', async () => {
      const lateLogs = [{ ...mockHotlineLog, isLateLog: true }];
      hotlineRepository.findAndCount.mockResolvedValue([lateLogs, 1]);

      const result = await service.getLateLogs(undefined, 20);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { isLateLog: true, deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.page).toBe(1);
    });

    it('should use default limit 20 when limit is undefined', async () => {
      const lateLogs = [{ ...mockHotlineLog, isLateLog: true }];
      hotlineRepository.findAndCount.mockResolvedValue([lateLogs, 1]);

      const result = await service.getLateLogs(1, undefined);

      expect(hotlineRepository.findAndCount).toHaveBeenCalledWith({
        where: { isLateLog: true, deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.limit).toBe(20);
    });
  });
});
