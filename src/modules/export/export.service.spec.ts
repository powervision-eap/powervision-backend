import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { IsNull } from 'typeorm';
import { ExportService } from './export.service';
import { Employee, Case } from '@/database/entities';
import { CsvReportGenerator } from '@/modules/reports/generators/csv-report.generator';
import { ExcelReportGenerator } from '@/modules/reports/generators/excel-report.generator';
import { createMockRepository, createMockQueue } from '../../../test/utils/test-helpers';
import { createEmployee, createCase } from '../../../test/utils/fixtures';

describe('ExportService', () => {
  let service: ExportService;
  let employeeRepo: ReturnType<typeof createMockRepository>;
  let caseRepo: ReturnType<typeof createMockRepository>;
  let reportQueue: ReturnType<typeof createMockQueue>;
  let csvGenerator: jest.Mocked<CsvReportGenerator>;
  let excelGenerator: jest.Mocked<ExcelReportGenerator>;

  beforeEach(async () => {
    employeeRepo = createMockRepository();
    caseRepo = createMockRepository();
    reportQueue = createMockQueue();

    csvGenerator = {
      generate: jest.fn().mockReturnValue(Buffer.from('csv-data')),
    } as any;

    excelGenerator = {
      generate: jest.fn().mockResolvedValue(Buffer.from('xlsx-data')),
    } as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExportService,
        {
          provide: getRepositoryToken(Employee),
          useValue: employeeRepo,
        },
        {
          provide: getRepositoryToken(Case),
          useValue: caseRepo,
        },
        {
          provide: getQueueToken('report'),
          useValue: reportQueue,
        },
        {
          provide: CsvReportGenerator,
          useValue: csvGenerator,
        },
        {
          provide: ExcelReportGenerator,
          useValue: excelGenerator,
        },
      ],
    }).compile();

    service = module.get<ExportService>(ExportService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('exportEmployees', () => {
    it('should export employees as CSV', async () => {
      const accountId = 'account-uuid';
      const mockEmployees = [
        createEmployee({
          id: 'emp-1',
          accountId,
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
        }),
        createEmployee({
          id: 'emp-2',
          accountId,
          firstName: 'Jane',
          lastName: 'Smith',
          email: 'jane@example.com',
        }),
      ];

      employeeRepo.find.mockResolvedValue(mockEmployees);

      const result = await service.exportEmployees(accountId, 'csv');

      expect(employeeRepo.find).toHaveBeenCalledWith({
        where: { accountId, deletedAt: IsNull() },
        order: { lastName: 'ASC' },
      });
      expect(csvGenerator.generate).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            employeeNumber: mockEmployees[0].employeeNumber,
            firstName: 'John',
            lastName: 'Doe',
            email: 'john@example.com',
          }),
          expect.objectContaining({
            employeeNumber: mockEmployees[1].employeeNumber,
            firstName: 'Jane',
            lastName: 'Smith',
            email: 'jane@example.com',
          }),
        ]),
        expect.arrayContaining([
          'employeeNumber',
          'firstName',
          'lastName',
          'email',
          'phone',
          'department',
          'position',
          'status',
        ]),
      );
      expect(result.buffer).toBeInstanceOf(Buffer);
      expect(result.contentType).toBe('text/csv');
      expect(result.filename).toMatch(/employees-\d+\.csv/);
    });

    it('should export employees as XLSX', async () => {
      const accountId = 'account-uuid';
      const mockEmployees = [
        createEmployee({
          id: 'emp-1',
          accountId,
          firstName: 'John',
          lastName: 'Doe',
        }),
      ];

      employeeRepo.find.mockResolvedValue(mockEmployees);

      const result = await service.exportEmployees(accountId, 'xlsx');

      expect(employeeRepo.find).toHaveBeenCalledWith({
        where: { accountId, deletedAt: IsNull() },
        order: { lastName: 'ASC' },
      });
      expect(excelGenerator.generate).toHaveBeenCalledWith([
        {
          name: 'Employees',
          data: expect.arrayContaining([
            expect.objectContaining({
              employeeNumber: mockEmployees[0].employeeNumber,
              firstName: 'John',
              lastName: 'Doe',
            }),
          ]),
          columns: expect.arrayContaining([
            'employeeNumber',
            'firstName',
            'lastName',
            'email',
            'phone',
            'department',
            'position',
            'status',
          ]),
        },
      ]);
      expect(result.buffer).toBeInstanceOf(Buffer);
      expect(result.contentType).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      expect(result.filename).toMatch(/employees-\d+\.xlsx/);
    });

    it('should handle null optional fields with fallback to empty string', async () => {
      const accountId = 'account-uuid';
      const mockEmployee = createEmployee({
        id: 'emp-1',
        accountId,
        firstName: 'John',
        lastName: 'Doe',
        email: null,
        phone: null,
        department: null,
        position: null,
      });

      employeeRepo.find.mockResolvedValue([mockEmployee]);

      await service.exportEmployees(accountId, 'csv');

      expect(csvGenerator.generate).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            email: '',
            phone: '',
            department: '',
            position: '',
          }),
        ],
        expect.any(Array),
      );
    });

    it('should handle empty employee list', async () => {
      const accountId = 'account-uuid';
      employeeRepo.find.mockResolvedValue([]);

      const result = await service.exportEmployees(accountId, 'csv');

      expect(csvGenerator.generate).toHaveBeenCalledWith(
        [],
        expect.arrayContaining([
          'employeeNumber',
          'firstName',
          'lastName',
          'email',
          'phone',
          'department',
          'position',
          'status',
        ]),
      );
      expect(result.buffer).toBeInstanceOf(Buffer);
    });

    it('should map employee data correctly', async () => {
      const accountId = 'account-uuid';
      const mockEmployee = createEmployee({
        id: 'emp-1',
        accountId,
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        phone: '123-456-7890',
        department: 'Engineering',
        position: 'Software Engineer',
        status: 'active',
      });

      employeeRepo.find.mockResolvedValue([mockEmployee]);

      await service.exportEmployees(accountId, 'csv');

      expect(csvGenerator.generate).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            employeeNumber: mockEmployee.employeeNumber,
            firstName: 'John',
            lastName: 'Doe',
            email: 'john@example.com',
            phone: '123-456-7890',
            department: 'Engineering',
            position: 'Software Engineer',
            status: 'active',
          }),
        ],
        expect.arrayContaining([
          'employeeNumber',
          'firstName',
          'lastName',
          'email',
          'phone',
          'department',
          'position',
          'status',
        ]),
      );
    });
  });

  describe('exportCases', () => {
    it('should export cases as CSV with employee relation', async () => {
      const accountId = 'account-uuid';
      const mockCases = [
        createCase({
          id: 'case-1',
          accountId,
          caseNumber: 'CASE-001',
          status: 'open',
          priority: 'high',
          employee: createEmployee({
            firstName: 'John',
            lastName: 'Doe',
          }),
        }),
        createCase({
          id: 'case-2',
          accountId,
          caseNumber: 'CASE-002',
          status: 'closed',
          priority: 'medium',
          employee: createEmployee({
            firstName: 'Jane',
            lastName: 'Smith',
          }),
        }),
      ];

      caseRepo.find.mockResolvedValue(mockCases);

      const result = await service.exportCases(accountId, 'csv');

      expect(caseRepo.find).toHaveBeenCalledWith({
        where: { deletedAt: IsNull(), accountId },
        relations: ['employee'],
        order: { createdAt: 'DESC' },
      });
      expect(csvGenerator.generate).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            caseNumber: 'CASE-001',
            status: 'open',
            priority: 'high',
            employeeName: 'John Doe',
            createdAt: expect.any(Date),
          }),
          expect.objectContaining({
            caseNumber: 'CASE-002',
            status: 'closed',
            priority: 'medium',
            employeeName: 'Jane Smith',
            createdAt: expect.any(Date),
          }),
        ]),
      );
      expect(result.buffer).toBeInstanceOf(Buffer);
      expect(result.contentType).toBe('text/csv');
      expect(result.filename).toMatch(/cases-\d+\.csv/);
    });

    it('should export cases as XLSX', async () => {
      const accountId = 'account-uuid';
      const mockCases = [
        createCase({
          id: 'case-1',
          accountId,
          caseNumber: 'CASE-001',
          employee: createEmployee(),
        }),
      ];

      caseRepo.find.mockResolvedValue(mockCases);

      const result = await service.exportCases(accountId, 'xlsx');

      expect(caseRepo.find).toHaveBeenCalledWith({
        where: { deletedAt: IsNull(), accountId },
        relations: ['employee'],
        order: { createdAt: 'DESC' },
      });
      expect(excelGenerator.generate).toHaveBeenCalledWith([
        {
          name: 'Cases',
          data: expect.arrayContaining([
            expect.objectContaining({
              caseNumber: 'CASE-001',
            }),
          ]),
        },
      ]);
      expect(result.buffer).toBeInstanceOf(Buffer);
      expect(result.contentType).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      expect(result.filename).toMatch(/cases-\d+\.xlsx/);
    });

    it('should handle cases without employee relation', async () => {
      const accountId = 'account-uuid';
      const mockCase = createCase({
        id: 'case-1',
        accountId,
        caseNumber: 'CASE-001',
        employee: null,
      });

      caseRepo.find.mockResolvedValue([mockCase]);

      const result = await service.exportCases(accountId, 'csv');

      expect(csvGenerator.generate).toHaveBeenCalledWith([
        expect.objectContaining({
          caseNumber: 'CASE-001',
          employeeName: '',
        }),
      ]);
      expect(result.buffer).toBeInstanceOf(Buffer);
    });

    it('should handle empty case list', async () => {
      const accountId = 'account-uuid';
      caseRepo.find.mockResolvedValue([]);

      const result = await service.exportCases(accountId, 'csv');

      expect(csvGenerator.generate).toHaveBeenCalledWith([]);
      expect(result.buffer).toBeInstanceOf(Buffer);
    });

    it('should include employee name in case data', async () => {
      const accountId = 'account-uuid';
      const mockCase = createCase({
        id: 'case-1',
        accountId,
        caseNumber: 'CASE-001',
        employee: createEmployee({
          firstName: 'John',
          lastName: 'Doe',
        }),
      });

      caseRepo.find.mockResolvedValue([mockCase]);

      await service.exportCases(accountId, 'csv');

      expect(csvGenerator.generate).toHaveBeenCalledWith([
        expect.objectContaining({
          caseNumber: 'CASE-001',
          employeeName: 'John Doe',
          status: expect.any(String),
          priority: expect.any(String),
          createdAt: expect.any(Date),
        }),
      ]);
    });
  });

  describe('queueExport', () => {
    it('should queue an export job for employees', async () => {
      const type = 'employees';
      const format = 'csv';
      const filters = { accountId: 'account-uuid' };

      reportQueue.add.mockResolvedValue({ id: 'job-123' } as any);

      const result = await service.queueExport(type, format, filters);

      expect(reportQueue.add).toHaveBeenCalledWith('export-report', {
        type,
        format,
        filters,
      });
      expect(result).toEqual({ jobId: 'job-123' });
    });

    it('should queue an export job for cases', async () => {
      const type = 'cases';
      const format = 'xlsx';
      const filters = {
        accountId: 'account-uuid',
        status: 'open',
        priority: 'high',
      };

      reportQueue.add.mockResolvedValue({ id: 'job-456' } as any);

      const result = await service.queueExport(type, format, filters);

      expect(reportQueue.add).toHaveBeenCalledWith('export-report', {
        type,
        format,
        filters,
      });
      expect(result).toEqual({ jobId: 'job-456' });
    });

    it('should queue export with empty filters', async () => {
      const type = 'employees';
      const format = 'csv';
      const filters = {};

      reportQueue.add.mockResolvedValue({ id: 'job-789' } as any);

      const result = await service.queueExport(type, format, filters);

      expect(reportQueue.add).toHaveBeenCalledWith('export-report', {
        type,
        format,
        filters: {},
      });
      expect(result).toEqual({ jobId: 'job-789' });
    });

    it('should handle queue failure', async () => {
      const type = 'employees';
      const format = 'csv';
      const filters = {};

      reportQueue.add.mockRejectedValue(new Error('Queue is full'));

      await expect(service.queueExport(type, format, filters)).rejects.toThrow('Queue is full');
    });
  });
});
