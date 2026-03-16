import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { ReportsService } from './reports.service';
import { SYSTEM_ACTOR_ID } from '@/common/constants/system.constants';
import {
  Case,
  Session,
  Contract,
  Account,
  Employee,
  HotlineLog,
  CriticalCase,
} from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import {
  createMockRepository,
  createMockQueue,
  createMockAuditService,
} from '../../../test/utils/test-helpers';
import {
  createAccount,
  createCase,
  createSession,
  createContract,
} from '../../../test/utils/fixtures';

describe('ReportsService', () => {
  let service: ReportsService;
  let caseRepository: ReturnType<typeof createMockRepository>;
  let sessionRepository: ReturnType<typeof createMockRepository>;
  let contractRepository: ReturnType<typeof createMockRepository>;
  let accountRepository: ReturnType<typeof createMockRepository>;
  let employeeRepository: ReturnType<typeof createMockRepository>;
  let hotlineLogRepository: ReturnType<typeof createMockRepository>;
  let criticalCaseRepository: ReturnType<typeof createMockRepository>;
  let reportQueue: ReturnType<typeof createMockQueue>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    caseRepository = createMockRepository();
    sessionRepository = createMockRepository();
    contractRepository = createMockRepository();
    accountRepository = createMockRepository();
    employeeRepository = createMockRepository();
    hotlineLogRepository = createMockRepository();
    criticalCaseRepository = createMockRepository();
    reportQueue = createMockQueue();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsService,
        {
          provide: getRepositoryToken(Case),
          useValue: caseRepository,
        },
        {
          provide: getRepositoryToken(Session),
          useValue: sessionRepository,
        },
        {
          provide: getRepositoryToken(Contract),
          useValue: contractRepository,
        },
        {
          provide: getRepositoryToken(Account),
          useValue: accountRepository,
        },
        {
          provide: getRepositoryToken(Employee),
          useValue: employeeRepository,
        },
        {
          provide: getRepositoryToken(HotlineLog),
          useValue: hotlineLogRepository,
        },
        {
          provide: getRepositoryToken(CriticalCase),
          useValue: criticalCaseRepository,
        },
        {
          provide: getQueueToken('report'),
          useValue: reportQueue,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
      ],
    }).compile();

    service = module.get<ReportsService>(ReportsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getUtilizationReport', () => {
    it('should calculate utilization rate for all sessions', async () => {
      const mockSessions = [
        createSession({ id: 'session-1', status: 'completed' }),
        createSession({ id: 'session-2', status: 'completed' }),
        createSession({ id: 'session-3', status: 'completed' }),
      ];

      const mockContracts = [
        createContract({ id: 'contract-1', sessionLimit: 10, sessionsUsed: 3 }),
        createContract({ id: 'contract-2', sessionLimit: 5, sessionsUsed: 0 }),
      ];

      sessionRepository.find.mockResolvedValue(mockSessions);
      contractRepository.find.mockResolvedValue(mockContracts);

      const result = await service.getUtilizationReport();

      expect(sessionRepository.find).toHaveBeenCalledWith({
        where: { status: 'completed', deletedAt: expect.anything() },
      });
      expect(contractRepository.find).toHaveBeenCalledWith({
        where: { deletedAt: expect.anything() },
      });
      expect(result).toEqual({
        totalSessionsCompleted: 3,
        totalSessionsAvailable: 15,
        totalSessionsUsed: 3,
        utilizationRate: '20.00',
        dateRange: null,
      });
    });

    it('should filter sessions by date range', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');
      const mockSessions = [
        createSession({ status: 'completed', completedAt: new Date('2026-01-15') }),
      ];
      const mockContracts = [createContract({ sessionLimit: 10, sessionsUsed: 1 })];

      sessionRepository.find.mockResolvedValue(mockSessions);
      contractRepository.find.mockResolvedValue(mockContracts);

      const result = await service.getUtilizationReport(startDate, endDate);

      expect(sessionRepository.find).toHaveBeenCalledWith({
        where: {
          status: 'completed',
          deletedAt: expect.anything(),
          completedAt: expect.anything(),
        },
      });
      expect(result.totalSessionsCompleted).toBe(1);
      expect(result.totalSessionsAvailable).toBe(10);
      expect(result.totalSessionsUsed).toBe(1);
      expect(result.dateRange).toEqual({ startDate, endDate });
    });

    it('should handle contracts with null sessionLimit', async () => {
      sessionRepository.find.mockResolvedValue([]);
      contractRepository.find.mockResolvedValue([
        createContract({ id: 'c-1', sessionLimit: null as any, sessionsUsed: null as any }),
      ]);

      const result = await service.getUtilizationReport();

      expect(result.totalSessionsAvailable).toBe(0);
      expect(result.totalSessionsUsed).toBe(0);
      expect(result.utilizationRate).toBe('0.00');
    });

    it('should handle zero sessions available', async () => {
      sessionRepository.find.mockResolvedValue([]);
      contractRepository.find.mockResolvedValue([]);

      const result = await service.getUtilizationReport();

      expect(result).toEqual({
        totalSessionsCompleted: 0,
        totalSessionsAvailable: 0,
        totalSessionsUsed: 0,
        utilizationRate: '0.00',
        dateRange: null,
      });
    });

    it('should calculate 100% utilization correctly', async () => {
      const mockSessions = Array(10)
        .fill(null)
        .map((_, i) => createSession({ id: `session-${i}`, status: 'completed' }));
      const mockContracts = [createContract({ sessionLimit: 10, sessionsUsed: 10 })];

      sessionRepository.find.mockResolvedValue(mockSessions);
      contractRepository.find.mockResolvedValue(mockContracts);

      const result = await service.getUtilizationReport();

      expect(result.utilizationRate).toBe('100.00');
    });
  });

  describe('getDetailedUtilizationReport', () => {
    it('should calculate detailed utilization for an account', async () => {
      const accountId = 'account-uuid';
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      const mockSessions = [
        createSession({
          id: 'session-1',
          status: 'completed',
          duration: 60,
          case: createCase({ accountId, employeeId: 'emp-1' }),
        }),
        createSession({
          id: 'session-2',
          status: 'completed',
          duration: 45,
          case: createCase({ accountId, employeeId: 'emp-2' }),
        }),
      ];

      sessionRepository.find.mockResolvedValue(mockSessions);
      employeeRepository.count.mockResolvedValue(50);

      const result = await service.getDetailedUtilizationReport(accountId, startDate, endDate);

      expect(sessionRepository.find).toHaveBeenCalledWith({
        where: {
          deletedAt: expect.anything(),
          completedAt: expect.anything(),
        },
        relations: ['case'],
      });
      expect(result).toEqual({
        dateRange: { startDate, endDate },
        totalSessions: 2,
        completedSessions: 2,
        cancelledSessions: 0,
        noShowSessions: 0,
        totalEmployees: 50,
        activeUsers: 2,
        utilizationPct: '4.00',
        avgDuration: '53',
      });
    });

    it('should return all sessions when accountId is empty', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      const mockSessions = [
        createSession({
          id: 's-1',
          status: 'completed',
          duration: 60,
          case: createCase({ accountId: 'acct-1', employeeId: 'emp-1' }),
        }),
      ];

      sessionRepository.find.mockResolvedValue(mockSessions);
      employeeRepository.count.mockResolvedValue(10);

      const result = await service.getDetailedUtilizationReport('', startDate, endDate);

      expect(result.totalSessions).toBe(1);
    });

    it('should handle zero employees', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      sessionRepository.find.mockResolvedValue([]);
      employeeRepository.count.mockResolvedValue(0);

      const result = await service.getDetailedUtilizationReport('acct-1', startDate, endDate);

      expect(result.utilizationPct).toBe('0.00');
    });

    it('should handle completed sessions with null duration', async () => {
      const accountId = 'account-uuid';
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      const mockSessions = [
        createSession({
          id: 's-1',
          status: 'completed',
          duration: null as any,
          case: createCase({ accountId, employeeId: 'emp-1' }),
        }),
      ];

      sessionRepository.find.mockResolvedValue(mockSessions);
      employeeRepository.count.mockResolvedValue(10);

      const result = await service.getDetailedUtilizationReport(accountId, startDate, endDate);

      expect(result.avgDuration).toBe('0');
    });

    it('should handle account with no sessions', async () => {
      const accountId = 'account-uuid';
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      sessionRepository.find.mockResolvedValue([]);
      employeeRepository.count.mockResolvedValue(20);

      const result = await service.getDetailedUtilizationReport(accountId, startDate, endDate);

      expect(result.totalSessions).toBe(0);
      expect(result.avgDuration).toBe('0');
    });

    it('should handle account with no active contract', async () => {
      const accountId = 'account-uuid';
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      sessionRepository.find.mockResolvedValue([]);
      employeeRepository.count.mockResolvedValue(10);

      const result = await service.getDetailedUtilizationReport(accountId, startDate, endDate);

      expect(result.totalSessions).toBe(0);
    });
  });

  describe('getAccountReport', () => {
    it('should return comprehensive account report', async () => {
      const accountId = 'account-uuid';
      const mockAccount = createAccount({
        id: accountId,
        name: 'Test Company',
        industry: 'Technology',
      });

      const mockEmpQb = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          { status: 'active', count: '80' },
          { status: 'separated', count: '20' },
        ]),
      };
      accountRepository.findOne.mockResolvedValue(mockAccount);
      caseRepository.count.mockResolvedValue(25);

      employeeRepository.createQueryBuilder.mockReturnValue(mockEmpQb as any);
      contractRepository.find.mockResolvedValue([
        createContract({
          id: 'contract-1',
          status: 'active',
          contractNumber: 'CON-001',
          sessionLimit: 50,
          sessionsUsed: 20,
        }),
      ]);

      const result = await service.getAccountReport(accountId);

      expect(accountRepository.findOne).toHaveBeenCalledWith({
        where: { id: accountId, deletedAt: expect.anything() },
      });
      expect(caseRepository.count).toHaveBeenCalledWith({
        where: { accountId, deletedAt: expect.anything() },
      });
      expect(employeeRepository.createQueryBuilder).toHaveBeenCalledWith('e');
      expect(result).toEqual({
        account: {
          id: mockAccount.id,
          name: mockAccount.name,
          contractedHeadcount: expect.any(Number),
        },
        totalCases: 25,
        totalEmployees: 100,
        activeEmployees: 80,
        separatedEmployees: 20,
        totalContracts: 1,
        activeContracts: 1,
        contracts: [
          {
            id: 'contract-1',
            contractNumber: 'CON-001',
            contractedHeadcount: expect.any(Number),
            sessionLimit: 50,
            sessionsUsed: 20,
            utilizationRate: '40.00',
          },
        ],
      });
    });

    it('should handle contract with zero sessionLimit', async () => {
      const accountId = 'account-uuid';
      const mockAccount = createAccount({ id: accountId, name: 'Test' });

      const mockEmpQb = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([]),
      };
      accountRepository.findOne.mockResolvedValue(mockAccount);
      caseRepository.count.mockResolvedValue(5);
      employeeRepository.createQueryBuilder.mockReturnValue(mockEmpQb as any);
      contractRepository.find.mockResolvedValue([
        createContract({
          id: 'c-1',
          status: 'active',
          contractNumber: 'CON-X',
          sessionLimit: 0,
          sessionsUsed: 0,
        }),
      ]);

      const result = await service.getAccountReport(accountId);

      expect(result!.contracts[0].utilizationRate).toBe('0.00');
    });

    it('should handle contract with null sessionsUsed', async () => {
      const accountId = 'account-uuid';
      const mockAccount = createAccount({ id: accountId, name: 'Test' });

      const mockEmpQb = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([]),
      };
      accountRepository.findOne.mockResolvedValue(mockAccount);
      caseRepository.count.mockResolvedValue(5);
      employeeRepository.createQueryBuilder.mockReturnValue(mockEmpQb as any);
      contractRepository.find.mockResolvedValue([
        createContract({
          id: 'c-1',
          status: 'active',
          contractNumber: 'CON-X',
          sessionLimit: 100,
          sessionsUsed: null as any,
        }),
      ]);

      const result = await service.getAccountReport(accountId);

      expect(result!.contracts[0].utilizationRate).toBe('0.00');
    });

    it('should handle account not found', async () => {
      accountRepository.findOne.mockResolvedValue(null);

      const result = await service.getAccountReport('non-existent-id');

      expect(result).toBeNull();
    });
  });

  describe('getAccountsListing', () => {
    it('should return listing of all accounts with stats', async () => {
      const mockAccounts = [
        createAccount({ id: 'account-1', name: 'Company A' }),
        createAccount({ id: 'account-2', name: 'Company B' }),
      ];

      const contractDate = new Date('2026-12-31');
      const mockEmployeeCounts = [
        { accountId: 'account-1', count: '50', activeCount: '35', separatedCount: '8' },
        { accountId: 'account-2', count: '30', activeCount: '20', separatedCount: '5' },
      ];
      const mockCaseCounts = [
        { accountId: 'account-1', count: '10' },
        { accountId: 'account-2', count: '5' },
      ];
      const mockActiveContracts = [
        {
          accountId: 'account-1',
          contractId: 'contract-1',
          contractNumber: 'CON-001',
          endDate: contractDate,
          sessionLimit: 100,
          sessionsUsed: 40,
        },
        {
          accountId: 'account-2',
          contractId: 'contract-2',
          contractNumber: 'CON-002',
          endDate: contractDate,
          sessionLimit: 50,
          sessionsUsed: 10,
        },
      ];

      accountRepository.find.mockResolvedValue(mockAccounts);

      // Mock the query builder calls for each repository
      const mockQueryBuilder = (data: any[]) => ({
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        andWhereInIds: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue(data),
        getMany: jest.fn().mockResolvedValue([]),
        getOne: jest.fn().mockResolvedValue(null),
        getCount: jest.fn().mockResolvedValue(0),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        getRawOne: jest.fn().mockResolvedValue(null),
      });

      employeeRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder(mockEmployeeCounts));
      caseRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder(mockCaseCounts));
      contractRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder(mockActiveContracts));

      const result = await service.getAccountsListing();

      expect(accountRepository.find).toHaveBeenCalledWith({
        where: { deletedAt: expect.anything() },
        order: { name: 'ASC' },
      });
      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        id: 'account-1',
        name: 'Company A',
        contractedHeadcount: expect.any(Number),
        employeeCount: 50,
        activeEmployeeCount: 35,
        separatedEmployeeCount: 8,
        caseCount: 10,
        activeContract: {
          contractNumber: 'CON-001',
          contractedHeadcount: expect.any(Number),
          endDate: contractDate,
          sessionLimit: 100,
          sessionsUsed: 40,
        },
      });
      expect(result[1]).toEqual({
        id: 'account-2',
        name: 'Company B',
        contractedHeadcount: expect.any(Number),
        employeeCount: 30,
        activeEmployeeCount: 20,
        separatedEmployeeCount: 5,
        caseCount: 5,
        activeContract: {
          contractNumber: 'CON-002',
          contractedHeadcount: expect.any(Number),
          endDate: contractDate,
          sessionLimit: 50,
          sessionsUsed: 10,
        },
      });
    });

    it('should handle accounts without active contracts', async () => {
      const mockAccounts = [createAccount({ id: 'account-1', name: 'Company C' })];

      const mockEmployeeCounts = [
        { accountId: 'account-1', count: '10', activeCount: '7', separatedCount: '2' },
      ];
      const mockCaseCounts = [{ accountId: 'account-1', count: '5' }];

      const mockQueryBuilder = (data: any[]) => ({
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        andWhereInIds: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue(data),
        getMany: jest.fn().mockResolvedValue([]),
        getOne: jest.fn().mockResolvedValue(null),
        getCount: jest.fn().mockResolvedValue(0),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        getRawOne: jest.fn().mockResolvedValue(null),
      });

      accountRepository.find.mockResolvedValue(mockAccounts);
      employeeRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder(mockEmployeeCounts));
      caseRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder(mockCaseCounts));
      contractRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder([]));

      const result = await service.getAccountsListing();

      expect(result[0].activeContract).toBeNull();
    });

    it('should handle empty accounts list', async () => {
      accountRepository.find.mockResolvedValue([]);

      const result = await service.getAccountsListing();

      expect(result).toEqual([]);
    });

    it('should default employeeCount and caseCount to 0 when account has no matching entries', async () => {
      const mockAccounts = [createAccount({ id: 'account-orphan', name: 'Orphan Corp' })];

      const mockQueryBuilder = (data: any[]) => ({
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        andWhereInIds: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue(data),
        getMany: jest.fn().mockResolvedValue([]),
        getOne: jest.fn().mockResolvedValue(null),
        getCount: jest.fn().mockResolvedValue(0),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        getRawOne: jest.fn().mockResolvedValue(null),
      });

      accountRepository.find.mockResolvedValue(mockAccounts);
      // Return empty arrays — no employees or cases for this account
      employeeRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder([]));
      caseRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder([]));
      contractRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder([]));

      const result = await service.getAccountsListing();

      expect(result).toHaveLength(1);
      expect(result[0].employeeCount).toBe(0);
      expect(result[0].caseCount).toBe(0);
      expect(result[0].activeContract).toBeNull();
    });
  });

  describe('getHrDashboard', () => {
    it('should return HR dashboard data for an account', async () => {
      const accountId = 'account-uuid';

      employeeRepository.count.mockResolvedValue(75);
      caseRepository.count
        .mockResolvedValueOnce(20) // total cases
        .mockResolvedValueOnce(5); // active cases

      const mockQueryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest
          .fn()
          .mockResolvedValue([
            createSession({ status: 'completed' }),
            createSession({ status: 'scheduled' }),
          ]),
      };

      sessionRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);
      contractRepository.findOne.mockResolvedValue(
        createContract({
          status: 'active',
          sessionLimit: 100,
          sessionsUsed: 40,
          endDate: new Date('2026-12-31'),
        }),
      );

      const result = await service.getHrDashboard(accountId);

      expect(employeeRepository.count).toHaveBeenCalledWith({
        where: { accountId, deletedAt: expect.anything() },
      });
      expect(caseRepository.count).toHaveBeenCalledWith({
        where: { accountId, deletedAt: expect.anything() },
      });
      expect(result).toEqual({
        employeeCount: 75,
        caseCount: 20,
        activeCases: 5,
        totalSessions: 2,
        completedSessions: 1,
        scheduledSessions: 1,
        contract: {
          sessionLimit: 100,
          sessionsUsed: 40,
          utilizationPct: '40.00',
          endDate: expect.any(Date),
        },
      });
    });

    it('should handle HR dashboard with zero sessionLimit contract', async () => {
      const accountId = 'account-uuid';

      employeeRepository.count.mockResolvedValue(10);
      caseRepository.count.mockResolvedValueOnce(5).mockResolvedValueOnce(2);

      const mockQueryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      sessionRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);
      contractRepository.findOne.mockResolvedValue(
        createContract({
          status: 'active',
          sessionLimit: 0,
          sessionsUsed: 0,
          endDate: new Date('2026-12-31'),
        }),
      );

      const result = await service.getHrDashboard(accountId);

      expect(result.contract!.utilizationPct).toBe('0.00');
    });

    it('should handle HR dashboard without active contract', async () => {
      const accountId = 'account-uuid';

      employeeRepository.count.mockResolvedValue(50);
      caseRepository.count.mockResolvedValueOnce(10).mockResolvedValueOnce(3);

      const mockQueryBuilder = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };

      sessionRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);
      contractRepository.findOne.mockResolvedValue(null);

      const result = await service.getHrDashboard(accountId);

      expect(result.contract).toBeNull();
    });
  });

  describe('getEngagementReport', () => {
    it('should return engagement metrics for date range', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      const mockCases = [
        createCase({ status: 'open', priority: 'normal' }),
        createCase({ status: 'in_progress', priority: 'high' }),
        createCase({ status: 'closed', priority: 'normal' }),
      ];

      const mockSessions = [
        createSession({ status: 'completed', duration: 60 }),
        createSession({ status: 'completed', duration: 45 }),
      ];

      caseRepository.find.mockResolvedValue(mockCases);
      sessionRepository.find.mockResolvedValue(mockSessions);
      hotlineLogRepository.count.mockResolvedValue(50);
      sessionRepository.count
        .mockResolvedValueOnce(5) // cancelled sessions
        .mockResolvedValueOnce(3); // no show sessions

      const result = await service.getEngagementReport(startDate, endDate);

      expect(result).toEqual({
        dateRange: { startDate, endDate },
        totalCasesOpened: 3,
        totalSessionsCompleted: 2,
        hotlineCalls: 50,
        cancelledSessions: 5,
        noShowSessions: 3,
        cancellationRate: '71.43',
        noShowRate: '60.00',
        casesByStatus: {
          open: 1,
          in_progress: 1,
          closed: 1,
        },
        casesByPriority: {
          normal: 2,
          high: 1,
        },
        averageSessionDuration: '52.50',
      });
    });

    it('should calculate completion rate correctly', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      caseRepository.find.mockResolvedValue([]);
      sessionRepository.find.mockResolvedValue([]);
      hotlineLogRepository.count.mockResolvedValue(0);
      sessionRepository.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

      const result = await service.getEngagementReport(startDate, endDate);

      expect(result.averageSessionDuration).toBe('0.00');
    });

    it('should handle sessions with null duration in engagement report', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      caseRepository.find.mockResolvedValue([]);
      sessionRepository.find.mockResolvedValue([
        createSession({ status: 'completed', duration: null as any }),
        createSession({ status: 'completed', duration: 60 }),
      ]);
      hotlineLogRepository.count.mockResolvedValue(0);
      sessionRepository.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

      const result = await service.getEngagementReport(startDate, endDate);

      expect(result.averageSessionDuration).toBe('30.00');
    });

    it('should handle zero cases', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      caseRepository.find.mockResolvedValue([]);
      sessionRepository.find.mockResolvedValue([]);
      hotlineLogRepository.count.mockResolvedValue(0);
      sessionRepository.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);

      const result = await service.getEngagementReport(startDate, endDate);

      expect(result.averageSessionDuration).toBe('0.00');
    });

    it('should calculate cancellationRate and noShowRate as 0.00 when both sessions and cancelled/noShow are 0', async () => {
      const startDate = new Date('2026-01-01');
      const endDate = new Date('2026-01-31');

      caseRepository.find.mockResolvedValue([]);
      sessionRepository.find.mockResolvedValue([]); // 0 completed sessions
      hotlineLogRepository.count.mockResolvedValue(0);
      sessionRepository.count
        .mockResolvedValueOnce(0) // 0 cancelled
        .mockResolvedValueOnce(0); // 0 no-show

      const result = await service.getEngagementReport(startDate, endDate);

      expect(result.cancellationRate).toBe('0.00');
      expect(result.noShowRate).toBe('0.00');
    });
  });

  describe('getDashboardSummary', () => {
    it('should return summary of all entities', async () => {
      accountRepository.count.mockResolvedValue(10);
      employeeRepository.count.mockResolvedValue(500);
      caseRepository.count
        .mockResolvedValueOnce(75) // total cases
        .mockResolvedValueOnce(25); // open cases
      sessionRepository.count
        .mockResolvedValueOnce(150) // total sessions
        .mockResolvedValueOnce(100); // completed sessions
      criticalCaseRepository.count.mockResolvedValue(5);
      contractRepository.find.mockResolvedValue([
        createContract({ sessionLimit: 10, sessionsUsed: 5 }),
        createContract({ sessionLimit: 5, sessionsUsed: 3 }),
      ]);

      const result = await service.getDashboardSummary();

      expect(result).toMatchObject({
        totalAccounts: 10,
        totalEmployees: 500,
        totalCases: 75,
        openCases: 25,
        totalSessions: 150,
        completedSessions: 100,
        activeCriticalCases: 5,
        utilizationRate: expect.any(Number),
      });
    });

    it('should handle all zero counts', async () => {
      accountRepository.count.mockResolvedValue(0);
      employeeRepository.count.mockResolvedValue(0);
      caseRepository.count.mockResolvedValue(0);
      sessionRepository.count.mockResolvedValue(0);
      criticalCaseRepository.count.mockResolvedValue(0);
      contractRepository.find.mockResolvedValue([]);

      const result = await service.getDashboardSummary();

      expect(result).toMatchObject({
        totalAccounts: 0,
        totalEmployees: 0,
        totalCases: 0,
        openCases: 0,
        totalSessions: 0,
        completedSessions: 0,
        activeCriticalCases: 0,
        utilizationRate: 0,
      });
    });
  });

  describe('queueExport', () => {
    it('should queue a report export job', async () => {
      const type = 'utilization';
      const format = 'xlsx';
      const filters = { accountId: 'account-uuid' };
      const actorId = 'user-uuid';

      reportQueue.add.mockResolvedValue({ id: 'job-123' } as any);

      const result = await service.queueExport(type, format, filters, actorId);

      expect(reportQueue.add).toHaveBeenCalledWith('export-report', {
        type,
        format,
        filters,
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'EXPORT_REQUESTED',
          entityType: 'report',
          // BullMQ job IDs are not UUIDs — entityId is null per audit contract
          entityId: null,
          actorId,
        }),
      );
      expect(result).toEqual({ jobId: 'job-123' });
    });

    it('should queue export with date range filters', async () => {
      const type = 'engagement';
      const format = 'csv';
      const filters = {
        startDate: new Date('2026-01-01').toISOString(),
        endDate: new Date('2026-01-31').toISOString(),
      };

      reportQueue.add.mockResolvedValue({ id: 'job-456' } as any);

      const result = await service.queueExport(type, format, filters as any);

      expect(reportQueue.add).toHaveBeenCalledWith('export-report', {
        type,
        format,
        filters,
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'EXPORT_REQUESTED',
          entityType: 'report',
          entityId: null,
          actorId: SYSTEM_ACTOR_ID,
        }),
      );
      expect(result).toEqual({ jobId: 'job-456' });
    });

    it('should handle queue failure', async () => {
      const type = 'utilization';
      const format = 'csv';
      const filters = {};

      reportQueue.add.mockRejectedValue(new Error('Queue unavailable'));

      await expect(service.queueExport(type, format, filters)).rejects.toThrow('Queue unavailable');
    });
  });

  describe('getUserSummaryReport', () => {
    it('should return total, active, and inactive employee counts', async () => {
      employeeRepository.count
        .mockResolvedValueOnce(100) // total
        .mockResolvedValueOnce(80); // active

      const result = await service.getUserSummaryReport();

      expect(result).toEqual({
        totalEmployees: 100,
        activeEmployees: 80,
        inactiveEmployees: 20,
      });
      expect(employeeRepository.count).toHaveBeenCalledTimes(2);
      expect(employeeRepository.count).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ status: 'active' }) }),
      );
      // The first call (total count) must NOT include a status filter
      expect(employeeRepository.count).toHaveBeenNthCalledWith(
        1,
        expect.not.objectContaining({
          where: expect.objectContaining({ status: expect.anything() }),
        }),
      );
    });

    it('should handle zero employees', async () => {
      employeeRepository.count
        .mockResolvedValueOnce(0) // total
        .mockResolvedValueOnce(0); // active

      const result = await service.getUserSummaryReport();

      expect(result).toEqual({
        totalEmployees: 0,
        activeEmployees: 0,
        inactiveEmployees: 0,
      });
      expect(employeeRepository.count).toHaveBeenCalledTimes(2);
      expect(employeeRepository.count).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ status: 'active' }) }),
      );
    });
  });

  describe('getAccountSummaryReport', () => {
    it('should return all accounts when no filters provided', async () => {
      const mockAccounts = [
        createAccount({
          id: 'acc-1',
          name: 'Alpha Corp',
          isActive: true,
          companyCode: 'ALPHA',
        } as any),
        createAccount({
          id: 'acc-2',
          name: 'Beta Inc',
          isActive: false,
          companyCode: 'BETA',
        } as any),
      ];
      accountRepository.find.mockResolvedValue(mockAccounts);

      // Mock the contract query builder for headcount lookup
      const mockQb = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([
          { accountId: 'acc-1', contractedHeadcount: 50 },
          { accountId: 'acc-2', contractedHeadcount: 30 },
        ]),
      };
      contractRepository.createQueryBuilder.mockReturnValue(mockQb as any);

      const result = await service.getAccountSummaryReport();

      expect(accountRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: expect.anything() }),
        }),
      );
      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({ id: 'acc-1', name: 'Alpha Corp' });
    });

    it('should filter accounts by search term', async () => {
      accountRepository.find.mockResolvedValue([]);

      await service.getAccountSummaryReport({ search: 'acme' });

      expect(accountRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ name: expect.anything() }),
        }),
      );
    });

    it('should filter accounts by active status', async () => {
      accountRepository.find.mockResolvedValue([]);

      await service.getAccountSummaryReport({ status: 'active' });

      expect(accountRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ isActive: true }),
        }),
      );
    });

    it('should filter accounts by inactive status', async () => {
      accountRepository.find.mockResolvedValue([]);

      await service.getAccountSummaryReport({ status: 'inactive' });

      expect(accountRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ isActive: false }),
        }),
      );
    });

    it('should return empty array when no accounts match', async () => {
      accountRepository.find.mockResolvedValue([]);

      const result = await service.getAccountSummaryReport({ search: 'nonexistent' });

      expect(result).toEqual([]);
    });
  });
});
