import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, Between, ILike } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  Case,
  Session,
  Contract,
  Account,
  Employee,
  HotlineLog,
  CriticalCase,
} from '@/database/entities';
import { AuditService } from '@/modules/audit/audit.service';
import { SYSTEM_ACTOR_ID } from '@/common/constants/system.constants';

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Case)
    private readonly caseRepository: Repository<Case>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    @InjectRepository(HotlineLog)
    private readonly hotlineLogRepository: Repository<HotlineLog>,
    @InjectRepository(CriticalCase)
    private readonly criticalCaseRepository: Repository<CriticalCase>,
    @InjectQueue('report')
    private readonly reportQueue: Queue,
    private readonly auditService: AuditService,
  ) {}

  async getUtilizationReport(startDate?: Date, endDate?: Date) {
    const dateFilter = startDate && endDate ? Between(startDate, endDate) : undefined;

    const sessions = await this.sessionRepository.find({
      where: {
        status: 'completed',
        deletedAt: IsNull(),
        ...(dateFilter && { completedAt: dateFilter }),
      },
    });

    const contracts = await this.contractRepository.find({
      where: { deletedAt: IsNull() },
    });

    const totalSessionsCompleted = sessions.length;
    const totalSessionsAvailable = contracts.reduce((sum, c) => sum + (c.sessionLimit || 0), 0);
    const totalSessionsUsed = contracts.reduce((sum, c) => sum + (c.sessionsUsed || 0), 0);
    const utilizationRate =
      totalSessionsAvailable > 0 ? (totalSessionsUsed / totalSessionsAvailable) * 100 : 0;

    return {
      totalSessionsCompleted,
      totalSessionsAvailable,
      totalSessionsUsed,
      utilizationRate: utilizationRate.toFixed(2),
      dateRange: startDate && endDate ? { startDate, endDate } : null,
    };
  }

  async getDetailedUtilizationReport(accountId: string, startDate: Date, endDate: Date) {
    const sessions = await this.sessionRepository.find({
      where: {
        deletedAt: IsNull(),
        completedAt: Between(startDate, endDate),
      },
      relations: ['case'],
    });

    const accountSessions = accountId
      ? sessions.filter((s) => s.case?.accountId === accountId)
      : sessions;

    const completed = accountSessions.filter((s) => s.status === 'completed');
    const cancelled = accountSessions.filter((s) => s.status === 'cancelled');
    const noShow = accountSessions.filter((s) => s.attendance === 'no_show');

    const employees = await this.employeeRepository.count({
      where: { ...(accountId && { accountId }), deletedAt: IsNull() },
    });

    const activeUsers = new Set(accountSessions.map((s) => s.case?.employeeId).filter(Boolean))
      .size;

    return {
      dateRange: { startDate, endDate },
      totalSessions: accountSessions.length,
      completedSessions: completed.length,
      cancelledSessions: cancelled.length,
      noShowSessions: noShow.length,
      totalEmployees: employees,
      activeUsers,
      utilizationPct: employees > 0 ? ((activeUsers / employees) * 100).toFixed(2) : '0.00',
      avgDuration:
        completed.length > 0
          ? (completed.reduce((sum, s) => sum + (s.duration || 0), 0) / completed.length).toFixed(0)
          : '0',
    };
  }

  async getAccountReport(accountId: string) {
    const account = await this.accountRepository.findOne({
      where: { id: accountId, deletedAt: IsNull() },
    });

    if (!account) {
      return null;
    }

    const cases = await this.caseRepository.count({
      where: { accountId, deletedAt: IsNull() },
    });

    const [employeeStatusRows, contracts] = await Promise.all([
      this.employeeRepository
        .createQueryBuilder('e')
        .select('e.status', 'status')
        .addSelect('COUNT(*)', 'count')
        .where('e.account_id = :accountId', { accountId })
        .andWhere('e.deleted_at IS NULL')
        .groupBy('e.status')
        .getRawMany<{ status: string; count: string }>(),
      this.contractRepository.find({
        where: { accountId, deletedAt: IsNull() },
      }),
    ]);

    const statusMap = new Map(employeeStatusRows.map((r) => [r.status, parseInt(r.count, 10)]));
    const activeEmployees = statusMap.get('active') ?? 0;
    const separatedEmployees = statusMap.get('separated') ?? 0;
    const totalEmployees = Array.from(statusMap.values()).reduce((sum, c) => sum + c, 0);

    const activeContracts = contracts.filter((c) => c.status === 'active');

    const activeContract = activeContracts[0] ?? null;

    return {
      account: {
        id: account.id,
        name: account.name,
        contractedHeadcount: activeContract?.contractedHeadcount ?? 0,
      },
      totalCases: cases,
      totalEmployees,
      activeEmployees,
      separatedEmployees,
      totalContracts: contracts.length,
      activeContracts: activeContracts.length,
      contracts: activeContracts.map((c) => ({
        id: c.id,
        contractNumber: c.contractNumber,
        sessionLimit: c.sessionLimit,
        sessionsUsed: c.sessionsUsed,
        contractedHeadcount: c.contractedHeadcount,
        utilizationRate:
          c.sessionLimit > 0 ? (((c.sessionsUsed || 0) / c.sessionLimit) * 100).toFixed(2) : '0.00',
      })),
    };
  }

  async getAccountsListing() {
    // Fetch all accounts with single query
    const accounts = await this.accountRepository.find({
      where: { deletedAt: IsNull() },
      order: { name: 'ASC' },
    });

    // Get all account IDs
    const accountIds = accounts.map((a) => a.id);

    // Short-circuit if there are no accounts to avoid SQL syntax errors from IN ()
    if (accountIds.length === 0) {
      return [];
    }

    // Aggregate employee and case counts using single query per entity type (eliminates N+1)
    // NOTE: andWhere('x.account_id IN (:...accountIds)') is used instead of andWhereInIds()
    // because andWhereInIds filters by the entity's primary key (own UUID), not by account_id FK.
    const [employeeCounts, caseCounts, activeContracts] = await Promise.all([
      this.employeeRepository
        .createQueryBuilder('e')
        .select('e.account_id', 'accountId')
        .addSelect('COUNT(*)', 'count')
        .addSelect(`SUM(CASE WHEN e.status = 'active' THEN 1 ELSE 0 END)`, 'activeCount')
        .addSelect(`SUM(CASE WHEN e.status = 'separated' THEN 1 ELSE 0 END)`, 'separatedCount')
        .where('e.deleted_at IS NULL')
        .andWhere('e.account_id IN (:...accountIds)', { accountIds })
        .groupBy('e.account_id')
        .getRawMany(),
      this.caseRepository
        .createQueryBuilder('c')
        .select('c.account_id', 'accountId')
        .addSelect('COUNT(*)', 'count')
        .where('c.deleted_at IS NULL')
        .andWhere('c.account_id IN (:...accountIds)', { accountIds })
        .groupBy('c.account_id')
        .getRawMany(),
      this.contractRepository
        .createQueryBuilder('c')
        .select('c.account_id', 'accountId')
        .addSelect('c.id', 'contractId')
        .addSelect('c.contract_number', 'contractNumber')
        .addSelect('c.end_date', 'endDate')
        .addSelect('c.session_limit', 'sessionLimit')
        .addSelect('c.sessions_used', 'sessionsUsed')
        .addSelect('c.contracted_headcount', 'contractedHeadcount')
        .where('c.status = :status', { status: 'active' })
        .andWhere('c.deleted_at IS NULL')
        .andWhere('c.account_id IN (:...accountIds)', { accountIds })
        .orderBy('c.end_date', 'DESC')
        .getRawMany(),
    ]);

    const typedEmployeeCounts = employeeCounts as Array<{
      accountId: string;
      count: string;
      activeCount: string;
      separatedCount: string;
    }>;
    const typedCaseCounts = caseCounts as Array<{ accountId: string; count: string }>;
    const typedContracts = activeContracts as Array<{
      accountId: string;
      contractId: string;
      contractNumber: string;
      endDate: string;
      sessionLimit: number;
      sessionsUsed: number;
      contractedHeadcount: number;
    }>;

    const employeeCountMap = new Map(
      typedEmployeeCounts.map((r) => [r.accountId, parseInt(r.count, 10)]),
    );
    const activeEmployeeCountMap = new Map(
      typedEmployeeCounts.map((r) => [r.accountId, parseInt(r.activeCount, 10) || 0]),
    );
    const separatedEmployeeCountMap = new Map(
      typedEmployeeCounts.map((r) => [r.accountId, parseInt(r.separatedCount, 10) || 0]),
    );
    const caseCountMap = new Map(typedCaseCounts.map((r) => [r.accountId, parseInt(r.count, 10)]));

    // Map active contracts by account ID, taking the most recent (end_date DESC)
    const contractByAccountId = new Map<string, (typeof typedContracts)[0]>();
    typedContracts.forEach((contract) => {
      if (!contractByAccountId.has(contract.accountId)) {
        contractByAccountId.set(contract.accountId, contract);
      }
    });

    return accounts.map((account) => {
      const contract = contractByAccountId.get(account.id);
      return {
        id: account.id,
        name: account.name,
        contractedHeadcount: contract ? Number(contract.contractedHeadcount) : 0,
        employeeCount: employeeCountMap.get(account.id) || 0,
        activeEmployeeCount: activeEmployeeCountMap.get(account.id) || 0,
        separatedEmployeeCount: separatedEmployeeCountMap.get(account.id) || 0,
        caseCount: caseCountMap.get(account.id) || 0,
        activeContract: contract
          ? {
              contractNumber: contract.contractNumber,
              endDate: contract.endDate,
              sessionLimit: contract.sessionLimit,
              sessionsUsed: contract.sessionsUsed,
              contractedHeadcount: Number(contract.contractedHeadcount),
            }
          : null,
      };
    });
  }

  async getHrDashboard(accountId: string) {
    const [employeeCount, caseCount, activeCases, sessions] = await Promise.all([
      this.employeeRepository.count({ where: { accountId, deletedAt: IsNull() } }),
      this.caseRepository.count({ where: { accountId, deletedAt: IsNull() } }),
      this.caseRepository.count({ where: { accountId, status: 'open', deletedAt: IsNull() } }),
      this.sessionRepository
        .createQueryBuilder('session')
        .innerJoin('session.case', 'case')
        .where('case.account_id = :accountId', { accountId })
        .andWhere('session.deleted_at IS NULL')
        .getMany(),
    ]);

    const completed = sessions.filter((s) => s.status === 'completed').length;
    const scheduled = sessions.filter((s) => s.status === 'scheduled').length;

    const contract = await this.contractRepository.findOne({
      where: { accountId, status: 'active', deletedAt: IsNull() },
      order: { endDate: 'DESC' },
    });

    return {
      employeeCount,
      caseCount,
      activeCases,
      totalSessions: sessions.length,
      completedSessions: completed,
      scheduledSessions: scheduled,
      contract: contract
        ? {
            sessionLimit: contract.sessionLimit,
            sessionsUsed: contract.sessionsUsed,
            utilizationPct:
              contract.sessionLimit > 0
                ? ((contract.sessionsUsed / contract.sessionLimit) * 100).toFixed(2)
                : '0.00',
            endDate: contract.endDate,
          }
        : null,
    };
  }

  async getEngagementReport(startDate: Date, endDate: Date) {
    const cases = await this.caseRepository.find({
      where: {
        createdAt: Between(startDate, endDate),
        deletedAt: IsNull(),
      },
    });

    const sessions = await this.sessionRepository.find({
      where: {
        status: 'completed',
        completedAt: Between(startDate, endDate),
        deletedAt: IsNull(),
      },
    });

    const hotlineCalls = await this.hotlineLogRepository.count({
      where: {
        createdAt: Between(startDate, endDate),
        deletedAt: IsNull(),
      },
    });

    const casesByStatus = cases.reduce(
      (acc, c) => {
        acc[c.status] = (acc[c.status] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    const casesByPriority = cases.reduce(
      (acc, c) => {
        acc[c.priority] = (acc[c.priority] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    const cancelledSessions = await this.sessionRepository.count({
      where: {
        status: 'cancelled',
        createdAt: Between(startDate, endDate),
        deletedAt: IsNull(),
      },
    });

    const noShowSessions = await this.sessionRepository.count({
      where: {
        attendance: 'no_show',
        createdAt: Between(startDate, endDate),
        deletedAt: IsNull(),
      },
    });

    return {
      dateRange: { startDate, endDate },
      totalCasesOpened: cases.length,
      totalSessionsCompleted: sessions.length,
      hotlineCalls,
      cancelledSessions,
      noShowSessions,
      cancellationRate:
        sessions.length + cancelledSessions > 0
          ? ((cancelledSessions / (sessions.length + cancelledSessions)) * 100).toFixed(2)
          : '0.00',
      noShowRate:
        sessions.length + noShowSessions > 0
          ? ((noShowSessions / (sessions.length + noShowSessions)) * 100).toFixed(2)
          : '0.00',
      casesByStatus,
      casesByPriority,
      averageSessionDuration:
        sessions.length > 0
          ? (sessions.reduce((sum, s) => sum + (s.duration || 0), 0) / sessions.length).toFixed(2)
          : '0.00',
    };
  }

  async getDashboardSummary() {
    const [totalAccounts, totalEmployees, totalCases, totalSessions, contracts] = await Promise.all(
      [
        this.accountRepository.count({ where: { deletedAt: IsNull() } }),
        this.employeeRepository.count({ where: { deletedAt: IsNull() } }),
        this.caseRepository.count({ where: { deletedAt: IsNull() } }),
        this.sessionRepository.count({ where: { deletedAt: IsNull() } }),
        this.contractRepository.find({ where: { deletedAt: IsNull() } }),
      ],
    );

    const openCases = await this.caseRepository.count({
      where: { status: 'open', deletedAt: IsNull() },
    });

    const completedSessions = await this.sessionRepository.count({
      where: { status: 'completed', deletedAt: IsNull() },
    });

    const activeCriticalCases = await this.criticalCaseRepository.count({
      where: { status: 'active', deletedAt: IsNull() },
    });

    const totalSessionsAvailable = contracts.reduce((sum, c) => sum + (c.sessionLimit || 0), 0);
    const totalSessionsUsed = contracts.reduce((sum, c) => sum + (c.sessionsUsed || 0), 0);
    const utilizationRate =
      totalSessionsAvailable > 0
        ? parseFloat(((totalSessionsUsed / totalSessionsAvailable) * 100).toFixed(2))
        : 0;

    return {
      totalAccounts,
      totalEmployees,
      totalCases,
      openCases,
      totalSessions,
      completedSessions,
      activeCriticalCases,
      utilizationRate,
    };
  }

  async queueExport(
    type: string,
    format: string,
    filters: Record<string, string>,
    actorId = SYSTEM_ACTOR_ID,
  ): Promise<{ jobId: string }> {
    const job = await this.reportQueue.add('export-report', {
      type,
      format,
      filters,
    });

    await this.auditService.log({
      action: 'EXPORT_REQUESTED',
      entityType: 'report',
      // BullMQ job IDs are numeric strings, not UUIDs — column is nullable.
      entityId: null,
      actorId,
      newValue: { type, format, filters },
    });

    return { jobId: job.id! };
  }

  async getUserSummaryReport() {
    const [totalEmployees, activeEmployees] = await Promise.all([
      this.employeeRepository.count({ where: { deletedAt: IsNull() } }),
      this.employeeRepository.count({ where: { status: 'active', deletedAt: IsNull() } }),
    ]);

    return {
      totalEmployees,
      activeEmployees,
      inactiveEmployees: totalEmployees - activeEmployees,
    };
  }

  async getAccountSummaryReport(filters?: { search?: string; status?: string }) {
    const accounts = await this.accountRepository.find({
      where: {
        deletedAt: IsNull(),
        ...(filters?.search ? { name: ILike(`%${filters.search}%`) } : {}),
        ...(filters?.status === 'active'
          ? { isActive: true }
          : filters?.status === 'inactive'
            ? { isActive: false }
            : {}),
      },
      order: { name: 'ASC' },
    });

    const accountIds = accounts.map((a) => a.id);

    // Fetch active contract headcounts in bulk
    const activeContracts =
      accountIds.length > 0
        ? await this.contractRepository
            .createQueryBuilder('c')
            .select('c.account_id', 'accountId')
            .addSelect('c.contracted_headcount', 'contractedHeadcount')
            .where('c.status = :status', { status: 'active' })
            .andWhere('c.deleted_at IS NULL')
            .andWhere('c.account_id IN (:...accountIds)', { accountIds })
            .getRawMany<{ accountId: string; contractedHeadcount: number }>()
        : [];

    const headcountMap = new Map(
      activeContracts.map((c) => [c.accountId, Number(c.contractedHeadcount)]),
    );

    return accounts.map((a) => ({
      id: a.id,
      name: a.name,
      contractedHeadcount: headcountMap.get(a.id) ?? 0,
      isActive: a.isActive,
      companyCode: a.companyCode,
    }));
  }
}
