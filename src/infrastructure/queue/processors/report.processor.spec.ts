import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bullmq';
import { ReportProcessor, ReportJobData } from './report.processor';
import { DeadLetterService } from '../dead-letter.service';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import { CsvReportGenerator } from '@/modules/reports/generators/csv-report.generator';
import { ExcelReportGenerator } from '@/modules/reports/generators/excel-report.generator';
import { PdfReportGenerator } from '@/modules/reports/generators/pdf-report.generator';
import { Case, Session, Account, Employee, HotlineLog, Contract } from '@/database/entities';

describe('ReportProcessor', () => {
  let processor: ReportProcessor;
  let deadLetterService: jest.Mocked<DeadLetterService>;
  let blobService: jest.Mocked<AzureBlobService>;
  let csvGenerator: jest.Mocked<CsvReportGenerator>;
  let excelGenerator: jest.Mocked<ExcelReportGenerator>;
  let pdfGenerator: jest.Mocked<PdfReportGenerator>;
  let caseRepo: jest.Mocked<Repository<Case>>;
  let sessionRepo: jest.Mocked<Repository<Session>>;
  let accountRepo: jest.Mocked<Repository<Account>>;
  let employeeRepo: jest.Mocked<Repository<Employee>>;
  let hotlineLogRepo: jest.Mocked<Repository<HotlineLog>>;
  let contractRepo: jest.Mocked<Repository<Contract>>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportProcessor,
        {
          provide: DeadLetterService,
          useValue: { sendToDeadLetter: jest.fn() },
        },
        {
          provide: AzureBlobService,
          useValue: { uploadFile: jest.fn() },
        },
        {
          provide: CsvReportGenerator,
          useValue: { generate: jest.fn() },
        },
        {
          provide: ExcelReportGenerator,
          useValue: { generate: jest.fn() },
        },
        {
          provide: PdfReportGenerator,
          useValue: { generate: jest.fn() },
        },
        {
          provide: getRepositoryToken(Case),
          useValue: { find: jest.fn() },
        },
        {
          provide: getRepositoryToken(Session),
          useValue: { find: jest.fn() },
        },
        {
          provide: getRepositoryToken(Account),
          useValue: { find: jest.fn() },
        },
        {
          provide: getRepositoryToken(Employee),
          useValue: { find: jest.fn() },
        },
        {
          provide: getRepositoryToken(HotlineLog),
          useValue: { find: jest.fn() },
        },
        {
          provide: getRepositoryToken(Contract),
          useValue: {
            find: jest.fn(),
            createQueryBuilder: jest.fn().mockReturnValue({
              select: jest.fn().mockReturnThis(),
              addSelect: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              andWhere: jest.fn().mockReturnThis(),
              orderBy: jest.fn().mockReturnThis(),
              getRawMany: jest.fn().mockResolvedValue([]),
            }),
          },
        },
      ],
    }).compile();

    processor = module.get<ReportProcessor>(ReportProcessor);
    deadLetterService = module.get(DeadLetterService);
    blobService = module.get(AzureBlobService);
    csvGenerator = module.get(CsvReportGenerator);
    excelGenerator = module.get(ExcelReportGenerator);
    pdfGenerator = module.get(PdfReportGenerator);
    caseRepo = module.get(getRepositoryToken(Case));
    sessionRepo = module.get(getRepositoryToken(Session));
    accountRepo = module.get(getRepositoryToken(Account));
    employeeRepo = module.get(getRepositoryToken(Employee));
    hotlineLogRepo = module.get(getRepositoryToken(HotlineLog));
    contractRepo = module.get(getRepositoryToken(Contract));

    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('process - utilization report', () => {
    it('should generate CSV utilization report', async () => {
      const sessions = [
        {
          id: 'session-1',
          caseId: 'case-1',
          status: 'completed',
          scheduledAt: new Date('2026-02-10'),
          completedAt: new Date('2026-02-10'),
          duration: 60,
          provider: { firstName: 'Dr.', lastName: 'Smith' },
        },
      ] as Session[];

      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-1',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue(sessions);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv data'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/report.csv');

      const result = await processor.process(mockJob);

      expect(sessionRepo.find).toHaveBeenCalled();
      expect(csvGenerator.generate).toHaveBeenCalledWith([
        {
          sessionId: 'session-1',
          caseId: 'case-1',
          provider: 'Dr. Smith',
          status: 'completed',
          scheduledAt: expect.any(Date),
          completedAt: expect.any(Date),
          duration: 60,
        },
      ]);
      expect(blobService.uploadFile).toHaveBeenCalledWith(
        expect.stringContaining('utilization-'),
        expect.any(Buffer),
        'exports',
        'text/csv',
      );
      expect(result).toEqual({ fileUrl: 'https://blob.storage/report.csv' });
    });

    it('should generate XLSX utilization report', async () => {
      const sessions = [] as Session[];

      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'xlsx',
        filters: { startDate: '2026-02-01', endDate: '2026-02-28' },
      };

      const mockJob = {
        id: 'job-2',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue(sessions);
      excelGenerator.generate.mockResolvedValue(Buffer.from('excel data'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/report.xlsx');

      const result = await processor.process(mockJob);

      expect(excelGenerator.generate).toHaveBeenCalledWith([
        { name: 'Utilization Report', data: [] },
      ]);
      expect(blobService.uploadFile).toHaveBeenCalledWith(
        expect.stringContaining('.xlsx'),
        expect.any(Buffer),
        'exports',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      expect(result.fileUrl).toBe('https://blob.storage/report.xlsx');
    });

    it('should generate PDF utilization report', async () => {
      const sessions = [] as Session[];

      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'pdf',
        filters: {},
      };

      const mockJob = {
        id: 'job-3',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue(sessions);
      pdfGenerator.generate.mockResolvedValue(Buffer.from('pdf data'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/report.pdf');

      const result = await processor.process(mockJob);

      expect(pdfGenerator.generate).toHaveBeenCalledWith('Utilization Report', []);
      expect(blobService.uploadFile).toHaveBeenCalledWith(
        expect.stringContaining('.pdf'),
        expect.any(Buffer),
        'exports',
        'application/pdf',
      );
      expect(result.fileUrl).toBe('https://blob.storage/report.pdf');
    });
  });

  describe('process - accounts report', () => {
    it('should generate accounts report with contracted headcount from active contract', async () => {
      const accounts = [
        {
          id: 'acc-1',
          name: 'Acme Corp',
          isActive: true,
          createdAt: new Date('2026-01-01'),
        },
      ] as Account[];

      const jobData: ReportJobData = {
        type: 'accounts',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-4',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      accountRepo.find.mockResolvedValue(accounts);
      // Mock the contract query builder chain
      const mockQb = {
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([{ accountId: 'acc-1', contractedHeadcount: 100 }]),
      };
      contractRepo.createQueryBuilder.mockReturnValue(mockQb as any);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv data'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/accounts.csv');

      const result = await processor.process(mockJob);

      expect(accountRepo.find).toHaveBeenCalled();
      expect(csvGenerator.generate).toHaveBeenCalledWith([
        {
          id: 'acc-1',
          name: 'Acme Corp',
          contractedHeadcount: 100,
          isActive: true,
          createdAt: expect.any(Date),
        },
      ]);
      expect(result.fileUrl).toBe('https://blob.storage/accounts.csv');
    });
  });

  describe('process - cases report', () => {
    it('should generate cases report with filters', async () => {
      const cases = [
        {
          caseNumber: 'CASE-001',
          status: 'open',
          priority: 'high',
          createdAt: new Date('2026-02-01'),
          employee: { firstName: 'John', lastName: 'Doe' },
        },
      ] as Case[];

      const jobData: ReportJobData = {
        type: 'cases',
        format: 'csv',
        filters: { accountId: 'account-1' },
      };

      const mockJob = {
        id: 'job-5',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      caseRepo.find.mockResolvedValue(cases);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv data'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/cases.csv');

      const result = await processor.process(mockJob);

      expect(caseRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            accountId: 'account-1',
          }),
        }),
      );
      expect(csvGenerator.generate).toHaveBeenCalledWith([
        {
          caseNumber: 'CASE-001',
          status: 'open',
          priority: 'high',
          employee: 'John Doe',
          createdAt: expect.any(Date),
        },
      ]);
      expect(result.fileUrl).toBe('https://blob.storage/cases.csv');
    });
  });

  describe('process - employees report', () => {
    it('should generate employees report', async () => {
      const employees = [
        {
          employeeNumber: 'EMP001',
          firstName: 'Jane',
          lastName: 'Smith',
          email: 'jane@example.com',
          department: 'IT',
          position: 'Developer',
          status: 'active',
        },
      ] as Employee[];

      const jobData: ReportJobData = {
        type: 'employees',
        format: 'xlsx',
        filters: { accountId: 'account-1' },
      };

      const mockJob = {
        id: 'job-6',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      employeeRepo.find.mockResolvedValue(employees);
      excelGenerator.generate.mockResolvedValue(Buffer.from('excel data'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/employees.xlsx');

      const result = await processor.process(mockJob);

      expect(employeeRepo.find).toHaveBeenCalled();
      expect(excelGenerator.generate).toHaveBeenCalledWith([
        {
          name: 'Employees Report',
          data: [
            {
              employeeNumber: 'EMP001',
              firstName: 'Jane',
              lastName: 'Smith',
              email: 'jane@example.com',
              department: 'IT',
              position: 'Developer',
              status: 'active',
            },
          ],
        },
      ]);
      expect(result.fileUrl).toBe('https://blob.storage/employees.xlsx');
    });
  });

  describe('process - engagement report', () => {
    it('should generate engagement report', async () => {
      const hotlineLogs = [
        {
          id: 'log-1',
          channel: 'phone',
          mode: 'voice',
          contactType: 'inbound',
          durationSeconds: 300,
          createdAt: new Date('2026-02-10'),
        },
      ] as HotlineLog[];

      const jobData: ReportJobData = {
        type: 'engagement',
        format: 'pdf',
        filters: { startDate: '2026-02-01', endDate: '2026-02-28' },
      };

      const mockJob = {
        id: 'job-7',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      hotlineLogRepo.find.mockResolvedValue(hotlineLogs);
      pdfGenerator.generate.mockResolvedValue(Buffer.from('pdf data'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/engagement.pdf');

      const result = await processor.process(mockJob);

      expect(hotlineLogRepo.find).toHaveBeenCalled();
      expect(pdfGenerator.generate).toHaveBeenCalledWith('Engagement Report', [
        {
          id: 'log-1',
          channel: 'phone',
          mode: 'voice',
          contactType: 'inbound',
          durationSeconds: 300,
          createdAt: expect.any(Date),
        },
      ]);
      expect(result.fileUrl).toBe('https://blob.storage/engagement.pdf');
    });
  });

  describe('process - unknown format', () => {
    it('should fall back to CSV for unknown format', async () => {
      const sessions = [] as Session[];

      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'json',
        filters: {},
      };

      const mockJob = {
        id: 'job-format-1',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue(sessions);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv fallback'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/report.csv');

      const result = await processor.process(mockJob);

      expect(csvGenerator.generate).toHaveBeenCalledWith([]);
      expect(blobService.uploadFile).toHaveBeenCalledWith(
        expect.stringContaining('.csv'),
        expect.any(Buffer),
        'exports',
        'application/octet-stream',
      );
      expect(result.fileUrl).toBe('https://blob.storage/report.csv');
    });
  });

  describe('process - utilization with null provider', () => {
    it('should handle session with null provider', async () => {
      const sessions = [
        {
          id: 'session-1',
          caseId: 'case-1',
          status: 'completed',
          scheduledAt: new Date(),
          completedAt: new Date(),
          duration: 60,
          provider: null,
        },
      ] as unknown as Session[];

      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-np-1',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue(sessions);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/report.csv');

      await processor.process(mockJob);

      expect(csvGenerator.generate).toHaveBeenCalledWith([
        expect.objectContaining({ provider: '' }),
      ]);
    });
  });

  describe('process - cases with null employee', () => {
    it('should handle case with null employee', async () => {
      const cases = [
        {
          caseNumber: 'CASE-002',
          status: 'open',
          priority: 'low',
          createdAt: new Date(),
          employee: null,
        },
      ] as unknown as Case[];

      const jobData: ReportJobData = {
        type: 'cases',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-ne-1',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      caseRepo.find.mockResolvedValue(cases);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/cases.csv');

      await processor.process(mockJob);

      expect(csvGenerator.generate).toHaveBeenCalledWith([
        expect.objectContaining({ employee: '' }),
      ]);
    });
  });

  describe('process - unknown report type', () => {
    it('should handle unknown report type gracefully', async () => {
      const jobData: ReportJobData = {
        type: 'unknown-type',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-8',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      csvGenerator.generate.mockReturnValue(Buffer.from(''));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/report.csv');

      const result = await processor.process(mockJob);

      expect(csvGenerator.generate).toHaveBeenCalledWith([]);
      expect(result.fileUrl).toBe('https://blob.storage/report.csv');
    });
  });

  describe('process - validation errors', () => {
    it('should throw error when type is missing', async () => {
      const jobData: ReportJobData = {
        type: null as any,
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-no-type',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      await expect(processor.process(mockJob)).rejects.toThrow(
        'Missing required fields: type or format',
      );
    });

    it('should throw error when format is missing', async () => {
      const jobData: ReportJobData = {
        type: 'utilization',
        format: null as any,
        filters: {},
      };

      const mockJob = {
        id: 'job-no-format',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      await expect(processor.process(mockJob)).rejects.toThrow(
        'Missing required fields: type or format',
      );
    });

    it('should handle errors during report generation', async () => {
      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-error',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockRejectedValue(new Error('Database connection lost'));

      await expect(processor.process(mockJob)).rejects.toThrow('Database connection lost');
    });

    it('should handle errors during file generation', async () => {
      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-gen-error',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue([]);
      csvGenerator.generate.mockImplementation(() => {
        throw new Error('CSV generation failed');
      });

      await expect(processor.process(mockJob)).rejects.toThrow('CSV generation failed');
    });

    it('should handle errors during blob upload', async () => {
      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-upload-error',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue([]);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockRejectedValue(new Error('Blob storage unavailable'));

      await expect(processor.process(mockJob)).rejects.toThrow('Blob storage unavailable');
    });
  });

  describe('onFailed', () => {
    it('should send to dead-letter queue after retries exhausted', async () => {
      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-9',
        data: jobData,
        attemptsMade: 2,
        opts: { attempts: 2 },
      } as unknown as Job<ReportJobData>;

      const error = new Error('Report generation failed');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'report',
        'job-9',
        jobData,
        'Report generation failed',
      );
    });

    it('should not send to dead-letter queue if retries not exhausted', async () => {
      const jobData: ReportJobData = {
        type: 'accounts',
        format: 'xlsx',
        filters: {},
      };

      const mockJob = {
        id: 'job-10',
        data: jobData,
        attemptsMade: 1,
        opts: { attempts: 2 },
      } as unknown as Job<ReportJobData>;

      const error = new Error('Temporary failure');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).not.toHaveBeenCalled();
    });

    it('should use default attempts (2) when opts.attempts is not specified', async () => {
      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-def',
        data: jobData,
        attemptsMade: 2,
        opts: {},
      } as unknown as Job<ReportJobData>;

      const error = new Error('Failed');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'report',
        'job-def',
        jobData,
        'Failed',
      );
    });

    it('should handle undefined job.id in onFailed', async () => {
      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: undefined,
        data: jobData,
        attemptsMade: 2,
        opts: { attempts: 2 },
      } as unknown as Job<ReportJobData>;

      const error = new Error('Failed');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'report',
        '',
        jobData,
        'Failed',
      );
    });
  });

  describe('process - cases report with date filters', () => {
    it('should apply date filters when startDate and endDate are provided', async () => {
      const cases = [
        {
          caseNumber: 'CASE-004',
          status: 'closed',
          priority: 'low',
          createdAt: new Date('2026-02-15'),
          employee: { firstName: 'Alice', lastName: 'Brown' },
        },
      ] as unknown as Case[];

      const jobData: ReportJobData = {
        type: 'cases',
        format: 'csv',
        filters: { startDate: '2026-02-01', endDate: '2026-02-28' },
      };

      const mockJob = {
        id: 'job-date-cases',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      caseRepo.find.mockResolvedValue(cases);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/cases.csv');

      await processor.process(mockJob);

      expect(caseRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            createdAt: expect.any(Object),
          }),
        }),
      );
    });
  });

  describe('process - cases report without accountId filter', () => {
    it('should generate cases report without accountId filter', async () => {
      const cases = [
        {
          caseNumber: 'CASE-003',
          status: 'open',
          priority: 'medium',
          createdAt: new Date(),
          employee: { firstName: 'John', lastName: 'Doe' },
        },
      ] as unknown as Case[];

      const jobData: ReportJobData = {
        type: 'cases',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-no-acct',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      caseRepo.find.mockResolvedValue(cases);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/cases.csv');

      await processor.process(mockJob);

      expect(caseRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.not.objectContaining({ accountId: expect.anything() }),
        }),
      );
    });
  });

  describe('process - utilization-detailed report', () => {
    it('should generate utilization-detailed report with same shape as utilization', async () => {
      const sessions = [
        {
          id: 'session-d1',
          caseId: 'case-d1',
          status: 'completed',
          scheduledAt: new Date('2026-02-10'),
          completedAt: new Date('2026-02-10'),
          duration: 90,
          provider: { firstName: 'Dr.', lastName: 'Lee' },
        },
      ] as Session[];

      const jobData: ReportJobData = {
        type: 'utilization-detailed',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-ud-1',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue(sessions);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv data'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/utilization-detailed.csv');

      const result = await processor.process(mockJob);

      expect(sessionRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: 'completed' }),
        }),
      );
      expect(csvGenerator.generate).toHaveBeenCalledWith([
        {
          sessionId: 'session-d1',
          caseId: 'case-d1',
          provider: 'Dr. Lee',
          status: 'completed',
          scheduledAt: expect.any(Date),
          completedAt: expect.any(Date),
          duration: 90,
        },
      ]);
      expect(result.fileUrl).toBe('https://blob.storage/utilization-detailed.csv');
    });

    it('should apply date filters for utilization-detailed report', async () => {
      const jobData: ReportJobData = {
        type: 'utilization-detailed',
        format: 'xlsx',
        filters: { startDate: '2026-02-01', endDate: '2026-02-28' },
      };

      const mockJob = {
        id: 'job-ud-2',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue([]);
      excelGenerator.generate.mockResolvedValue(Buffer.from('excel'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/ud.xlsx');

      await processor.process(mockJob);

      expect(sessionRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ completedAt: expect.any(Object) }),
        }),
      );
    });
  });

  describe('process - account report type', () => {
    it('should generate account report with accountId filter', async () => {
      const cases = [
        {
          caseNumber: 'CASE-A01',
          status: 'open',
          priority: 'high',
          createdAt: new Date('2026-02-01'),
          employee: { firstName: 'Bob', lastName: 'Chen' },
        },
      ] as unknown as Case[];

      const jobData: ReportJobData = {
        type: 'account',
        format: 'csv',
        filters: { accountId: 'acct-uuid-123' },
      };

      const mockJob = {
        id: 'job-acct-1',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      caseRepo.find.mockResolvedValue(cases);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/account.csv');

      const result = await processor.process(mockJob);

      expect(caseRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ accountId: 'acct-uuid-123' }),
        }),
      );
      expect(csvGenerator.generate).toHaveBeenCalledWith([
        {
          caseNumber: 'CASE-A01',
          status: 'open',
          priority: 'high',
          employee: 'Bob Chen',
          createdAt: expect.any(Date),
        },
      ]);
      expect(result.fileUrl).toBe('https://blob.storage/account.csv');
    });

    it('should generate account report without accountId filter (all cases)', async () => {
      const cases = [
        {
          caseNumber: 'CASE-A02',
          status: 'closed',
          priority: 'low',
          createdAt: new Date('2026-02-15'),
          employee: null,
        },
      ] as unknown as Case[];

      const jobData: ReportJobData = {
        type: 'account',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-acct-2',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      caseRepo.find.mockResolvedValue(cases);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/account2.csv');

      const result = await processor.process(mockJob);

      expect(caseRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.not.objectContaining({ accountId: expect.anything() }),
        }),
      );
      // Null employee handled gracefully
      expect(csvGenerator.generate).toHaveBeenCalledWith([
        expect.objectContaining({ employee: '' }),
      ]);
      expect(result.fileUrl).toBe('https://blob.storage/account2.csv');
    });
  });

  describe('process - date filters for utilization report', () => {
    it('should apply completedAt date filter for utilization report', async () => {
      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'csv',
        filters: { startDate: '2026-01-01', endDate: '2026-01-31' },
      };

      const mockJob = {
        id: 'job-util-date',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue([]);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/u.csv');

      await processor.process(mockJob);

      expect(sessionRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ completedAt: expect.any(Object) }),
        }),
      );
    });
  });

  describe('process - date filters for engagement report', () => {
    it('should apply createdAt date filter for engagement report', async () => {
      const jobData: ReportJobData = {
        type: 'engagement',
        format: 'csv',
        filters: { startDate: '2026-02-01', endDate: '2026-02-28' },
      };

      const mockJob = {
        id: 'job-eng-date',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      hotlineLogRepo.find.mockResolvedValue([]);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/e.csv');

      await processor.process(mockJob);

      expect(hotlineLogRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ createdAt: expect.any(Object) }),
        }),
      );
    });
  });

  describe('process - empty data for employees report', () => {
    it('should handle empty employees result gracefully', async () => {
      const jobData: ReportJobData = {
        type: 'employees',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-emp-empty',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      employeeRepo.find.mockResolvedValue([]);
      csvGenerator.generate.mockReturnValue(Buffer.from(''));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/empty-employees.csv');

      const result = await processor.process(mockJob);

      expect(csvGenerator.generate).toHaveBeenCalledWith([]);
      expect(result.fileUrl).toBe('https://blob.storage/empty-employees.csv');
    });
  });

  describe('process - empty data for accounts report', () => {
    it('should handle empty accounts result gracefully', async () => {
      const jobData: ReportJobData = {
        type: 'accounts',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-accts-empty',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      accountRepo.find.mockResolvedValue([]);
      csvGenerator.generate.mockReturnValue(Buffer.from(''));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/empty-accounts.csv');

      const result = await processor.process(mockJob);

      expect(csvGenerator.generate).toHaveBeenCalledWith([]);
      expect(result.fileUrl).toBe('https://blob.storage/empty-accounts.csv');
    });
  });

  describe('getReportTitle - unmapped type', () => {
    it('should return "Report" as fallback title for an unmapped report type', async () => {
      const jobData: ReportJobData = {
        type: 'some-future-type',
        format: 'pdf',
        filters: {},
      };

      const mockJob = {
        id: 'job-title-fallback',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      // unknown type returns [], then PDF generator called with fallback title
      pdfGenerator.generate.mockResolvedValue(Buffer.from(''));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/report.pdf');

      await processor.process(mockJob);

      // PDF generator is called with 'Report' as the fallback title
      expect(pdfGenerator.generate).toHaveBeenCalledWith('Report', []);
    });
  });

  describe('onFailed - null error message', () => {
    it('should handle error with empty message in onFailed', async () => {
      const jobData: ReportJobData = {
        type: 'utilization',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-null-err',
        data: jobData,
        attemptsMade: 2,
        opts: { attempts: 2 },
      } as unknown as Job<ReportJobData>;

      const error = new Error('');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'report',
        'job-null-err',
        jobData,
        '',
      );
    });
  });

  describe('process - utilization-detailed with null provider', () => {
    it('should fall back to empty string when provider is null', async () => {
      const sessions = [
        {
          id: 'session-no-prov',
          caseId: 'case-np-1',
          status: 'completed',
          scheduledAt: new Date('2026-03-01'),
          completedAt: new Date('2026-03-01'),
          duration: 60,
          provider: null, // null provider — should produce empty string
        },
      ] as unknown as Session[];

      const jobData: ReportJobData = {
        type: 'utilization-detailed',
        format: 'csv',
        filters: {},
      };

      const mockJob = {
        id: 'job-ud-null-prov',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      sessionRepo.find.mockResolvedValue(sessions);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/ud-null.csv');

      const result = await processor.process(mockJob);

      expect(csvGenerator.generate).toHaveBeenCalledWith([
        expect.objectContaining({ provider: '' }),
      ]);
      expect(result.fileUrl).toBe('https://blob.storage/ud-null.csv');
    });
  });

  describe('process - account report with date filter', () => {
    it('should apply createdAt date filter for account report', async () => {
      const jobData: ReportJobData = {
        type: 'account',
        format: 'csv',
        filters: { startDate: '2026-01-01', endDate: '2026-03-31' },
      };

      const mockJob = {
        id: 'job-acct-date',
        data: jobData,
      } as unknown as Job<ReportJobData>;

      caseRepo.find.mockResolvedValue([]);
      csvGenerator.generate.mockReturnValue(Buffer.from('csv'));
      blobService.uploadFile.mockResolvedValue('https://blob.storage/acct-date.csv');

      await processor.process(mockJob);

      expect(caseRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ createdAt: expect.any(Object) }),
        }),
      );
    });
  });
});
