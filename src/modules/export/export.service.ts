import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { CsvReportGenerator } from '@/modules/reports/generators/csv-report.generator';
import { ExcelReportGenerator } from '@/modules/reports/generators/excel-report.generator';
import { Case, Employee } from '@/database/entities';

@Injectable()
export class ExportService {
  private readonly logger = new Logger(ExportService.name);

  constructor(
    @InjectRepository(Employee)
    private readonly employeeRepo: Repository<Employee>,
    @InjectRepository(Case)
    private readonly caseRepo: Repository<Case>,
    @InjectQueue('report')
    private readonly reportQueue: Queue,
    private readonly csvGenerator: CsvReportGenerator,
    private readonly excelGenerator: ExcelReportGenerator,
  ) {}

  /**
   * Synchronous export for small datasets (< 1000 rows)
   * Returns buffer directly for immediate download
   */
  async exportEmployees(
    accountId: string,
    format: 'csv' | 'xlsx',
    status?: string,
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const employees = await this.employeeRepo.find({
      where: {
        ...(accountId ? { accountId } : {}),
        ...(status ? { status } : {}),
        deletedAt: IsNull(),
      },
      order: { lastName: 'ASC' },
    });

    const data = employees.map((e) => ({
      employeeNumber: e.employeeNumber,
      firstName: e.firstName,
      lastName: e.lastName,
      email: e.email || '',
      phone: e.phone || '',
      department: e.department || '',
      position: e.position || '',
      status: e.status,
    }));

    const columns = [
      'employeeNumber',
      'firstName',
      'lastName',
      'email',
      'phone',
      'department',
      'position',
      'status',
    ];

    if (format === 'xlsx') {
      const buffer = await this.excelGenerator.generate([{ name: 'Employees', data, columns }]);
      return {
        buffer,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `employees-${Date.now()}.xlsx`,
      };
    }

    const buffer = this.csvGenerator.generate(data, columns);
    return {
      buffer,
      contentType: 'text/csv',
      filename: `employees-${Date.now()}.csv`,
    };
  }

  async exportCases(
    accountId: string,
    format: 'csv' | 'xlsx',
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const cases = await this.caseRepo.find({
      where: {
        deletedAt: IsNull(),
        ...(accountId && { accountId }),
      },
      relations: ['employee'],
      order: { createdAt: 'DESC' },
    });

    const data = cases.map((c) => ({
      caseNumber: c.caseNumber,
      status: c.status,
      priority: c.priority,
      employeeName: c.employee ? `${c.employee.firstName} ${c.employee.lastName}` : '',
      createdAt: c.createdAt,
    }));

    if (format === 'xlsx') {
      const buffer = await this.excelGenerator.generate([{ name: 'Cases', data }]);
      return {
        buffer,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `cases-${Date.now()}.xlsx`,
      };
    }

    const buffer = this.csvGenerator.generate(data);
    return {
      buffer,
      contentType: 'text/csv',
      filename: `cases-${Date.now()}.csv`,
    };
  }

  /**
   * Queue large export for background processing
   */
  async queueExport(
    type: string,
    format: string,
    filters: Record<string, string>,
  ): Promise<{ jobId: string }> {
    const job = await this.reportQueue.add('export-report', {
      type,
      format,
      filters,
    });

    this.logger.log(`Queued export job ${job.id}: ${type} as ${format}`);
    return { jobId: job.id! };
  }
}
