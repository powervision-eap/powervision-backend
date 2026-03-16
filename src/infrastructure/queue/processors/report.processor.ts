import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, Between } from 'typeorm';
import { Job } from 'bullmq';
import { DeadLetterService } from '../dead-letter.service';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import { CsvReportGenerator } from '@/modules/reports/generators/csv-report.generator';
import { ExcelReportGenerator } from '@/modules/reports/generators/excel-report.generator';
import { PdfReportGenerator } from '@/modules/reports/generators/pdf-report.generator';
import { Case, Session, Account, Employee, HotlineLog, Contract } from '@/database/entities';

export interface ReportJobData {
  type: string; // utilization | accounts | engagement | cases | employees
  format: string; // csv | xlsx | pdf
  filters: Record<string, string>;
}

/**
 * Report processor - Generates PDF/Excel/CSV reports in background
 * Concurrency: 2 per pod
 *
 * lockDuration: 5 minutes (300000ms) - prevents job from being stalled during large report generation
 */
@Processor('report', { concurrency: 2, lockDuration: 300000 })
export class ReportProcessor extends WorkerHost {
  private readonly logger = new Logger(ReportProcessor.name);

  constructor(
    private readonly deadLetterService: DeadLetterService,
    private readonly blobService: AzureBlobService,
    private readonly csvGenerator: CsvReportGenerator,
    private readonly excelGenerator: ExcelReportGenerator,
    private readonly pdfGenerator: PdfReportGenerator,
    @InjectRepository(Case)
    private readonly caseRepo: Repository<Case>,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(Account)
    private readonly accountRepo: Repository<Account>,
    @InjectRepository(Employee)
    private readonly employeeRepo: Repository<Employee>,
    @InjectRepository(HotlineLog)
    private readonly hotlineLogRepo: Repository<HotlineLog>,
    @InjectRepository(Contract)
    private readonly contractRepo: Repository<Contract>,
  ) {
    super();
  }

  async process(job: Job<ReportJobData>): Promise<{ fileUrl: string }> {
    const { type, format, filters } = job.data;

    // Validate required fields
    if (!type || !format) {
      this.logger.error(
        `Report job ${job.id} missing required fields: type=${type}, format=${format}`,
      );
      throw new Error('Missing required fields: type or format');
    }

    this.logger.log(`Generating ${format} report: ${type}`);

    try {
      /* istanbul ignore next - filters defaults to empty object if not provided */
      const data = await this.fetchReportData(type, filters || {});
      const buffer = await this.generateFile(type, format, data);

      const fileName = `reports/${type}-${Date.now()}.${this.getExtension(format)}`;
      const fileUrl = await this.blobService.uploadFile(
        fileName,
        buffer,
        'exports',
        this.getContentType(format),
      );

      this.logger.log(`Report generated: ${fileName} (${buffer.length} bytes)`);
      return { fileUrl };
    } catch (error) {
      this.logger.error(
        `Report generation failed for ${type} (${format}): ${(error as Error).message}`,
      );
      throw error;
    }
  }

  private async fetchReportData(
    type: string,
    filters: Record<string, string>,
  ): Promise<Record<string, unknown>[]> {
    const dateFilter =
      filters.startDate && filters.endDate
        ? Between(new Date(filters.startDate), new Date(filters.endDate))
        : undefined;

    switch (type) {
      case 'utilization': {
        const sessions = await this.sessionRepo.find({
          where: {
            status: 'completed',
            deletedAt: IsNull(),
            ...(dateFilter && { completedAt: dateFilter }),
          },
          relations: ['case', 'provider'],
        });
        return sessions.map((s) => ({
          sessionId: s.id,
          caseId: s.caseId,
          provider: s.provider ? `${s.provider.firstName} ${s.provider.lastName}` : '',
          status: s.status,
          scheduledAt: s.scheduledAt,
          completedAt: s.completedAt,
          duration: s.duration,
        }));
      }

      case 'accounts': {
        const accounts = await this.accountRepo.find({
          where: { deletedAt: IsNull() },
          order: { name: 'ASC' },
        });
        const accountIds = accounts.map((a) => a.id);
        const activeContracts =
          accountIds.length > 0
            ? await this.contractRepo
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
          createdAt: a.createdAt,
        }));
      }

      case 'account': {
        const cases = await this.caseRepo.find({
          where: {
            deletedAt: IsNull(),
            ...(filters.accountId && { accountId: filters.accountId }),
            ...(dateFilter && { createdAt: dateFilter }),
          },
          relations: ['employee'],
          order: { createdAt: 'DESC' },
        });
        return cases.map((c) => ({
          caseNumber: c.caseNumber,
          status: c.status,
          priority: c.priority,
          employee: c.employee ? `${c.employee.firstName} ${c.employee.lastName}` : '',
          createdAt: c.createdAt,
        }));
      }

      case 'cases': {
        const cases = await this.caseRepo.find({
          where: {
            deletedAt: IsNull(),
            ...(filters.accountId && { accountId: filters.accountId }),
            ...(dateFilter && { createdAt: dateFilter }),
          },
          relations: ['employee'],
          order: { createdAt: 'DESC' },
        });
        return cases.map((c) => ({
          caseNumber: c.caseNumber,
          status: c.status,
          priority: c.priority,
          employee: c.employee ? `${c.employee.firstName} ${c.employee.lastName}` : '',
          createdAt: c.createdAt,
        }));
      }

      case 'employees': {
        const employees = await this.employeeRepo.find({
          where: {
            deletedAt: IsNull(),
            ...(filters.accountId && { accountId: filters.accountId }),
          },
          order: { lastName: 'ASC' },
        });
        return employees.map((e) => ({
          employeeNumber: e.employeeNumber,
          firstName: e.firstName,
          lastName: e.lastName,
          email: e.email,
          department: e.department,
          position: e.position,
          status: e.status,
        }));
      }

      case 'engagement': {
        const hotlineLogs = await this.hotlineLogRepo.find({
          where: {
            deletedAt: IsNull(),
            ...(dateFilter && { createdAt: dateFilter }),
          },
          order: { createdAt: 'DESC' },
        });
        return hotlineLogs.map((h) => ({
          id: h.id,
          channel: h.channel,
          mode: h.mode,
          contactType: h.contactType,
          durationSeconds: h.durationSeconds,
          createdAt: h.createdAt,
        }));
      }

      case 'utilization-detailed': {
        const sessions = await this.sessionRepo.find({
          where: {
            status: 'completed',
            deletedAt: IsNull(),
            ...(dateFilter && { completedAt: dateFilter }),
          },
          relations: ['case', 'provider'],
        });
        return sessions.map((s) => ({
          sessionId: s.id,
          caseId: s.caseId,
          provider: s.provider ? `${s.provider.firstName} ${s.provider.lastName}` : '',
          status: s.status,
          scheduledAt: s.scheduledAt,
          completedAt: s.completedAt,
          duration: s.duration,
        }));
      }

      default:
        this.logger.warn(`Unknown report type: ${type}`);
        return [];
    }
  }

  private async generateFile(
    type: string,
    format: string,
    data: Record<string, unknown>[],
  ): Promise<Buffer> {
    const title = this.getReportTitle(type);

    switch (format) {
      case 'csv':
        return this.csvGenerator.generate(data);
      case 'xlsx':
        return this.excelGenerator.generate([{ name: title, data }]);
      case 'pdf':
        return this.pdfGenerator.generate(title, data);
      default:
        return this.csvGenerator.generate(data);
    }
  }

  private getReportTitle(type: string): string {
    const titles: Record<string, string> = {
      utilization: 'Utilization Report',
      'utilization-detailed': 'Detailed Utilization Report',
      accounts: 'Accounts Report',
      account: 'Account Report',
      cases: 'Cases Report',
      employees: 'Employees Report',
      engagement: 'Engagement Report',
    };
    return titles[type] || 'Report';
  }

  private getExtension(format: string): string {
    const extensions: Record<string, string> = {
      csv: 'csv',
      xlsx: 'xlsx',
      pdf: 'pdf',
    };
    return extensions[format] || 'csv';
  }

  private getContentType(format: string): string {
    const types: Record<string, string> = {
      csv: 'text/csv',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      pdf: 'application/pdf',
    };
    return types[format] || 'application/octet-stream';
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<ReportJobData>, error: Error) {
    this.logger.error(
      `Report job ${job.id} failed (attempt ${job.attemptsMade}/${job.opts.attempts}): ${error.message}`,
    );

    if (job.attemptsMade >= (job.opts.attempts ?? 2)) {
      await this.deadLetterService.sendToDeadLetter(
        'report',
        job.id ?? '',
        job.data,
        error.message,
      );
    }
  }
}
