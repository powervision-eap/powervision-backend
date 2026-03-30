import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bullmq';
import { ImportProcessor, ImportJobData } from './import.processor';
import { DeadLetterService } from '../dead-letter.service';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import { ImportJob, Employee, Role } from '@/database/entities';
import { AuditService } from '@/modules/audit/audit.service';
import { UsersService } from '@/modules/users/users.service';
import { SYSTEM_ACTOR_ID } from '@/common/constants/system.constants';

describe('ImportProcessor', () => {
  let processor: ImportProcessor;
  let deadLetterService: jest.Mocked<DeadLetterService>;
  let blobService: jest.Mocked<AzureBlobService>;
  let importJobRepo: jest.Mocked<Repository<ImportJob>>;
  let employeeRepo: jest.Mocked<Repository<Employee>>;

  const mockImportJobRepo = {
    update: jest.fn(),
  };

  const mockEmployeeRepo = {
    find: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    save: jest.fn(),
    create: jest.fn((data) => data),
  };

  const mockAuditService = {
    log: jest.fn().mockResolvedValue(undefined),
  };

  const mockRoleRepo = {
    findOne: jest.fn().mockResolvedValue({ id: 'role-uuid', name: 'Regular_User' }),
  };

  const mockUsersService = {
    create: jest.fn().mockResolvedValue({ id: 'user-uuid' }),
    reinvite: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ImportProcessor,
        {
          provide: DeadLetterService,
          useValue: { sendToDeadLetter: jest.fn() },
        },
        {
          provide: AzureBlobService,
          useValue: { downloadFile: jest.fn() },
        },
        {
          provide: getRepositoryToken(ImportJob),
          useValue: mockImportJobRepo,
        },
        {
          provide: getRepositoryToken(Employee),
          useValue: mockEmployeeRepo,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
        {
          provide: getRepositoryToken(Role),
          useValue: mockRoleRepo,
        },
        {
          provide: UsersService,
          useValue: mockUsersService,
        },
      ],
    }).compile();

    processor = module.get<ImportProcessor>(ImportProcessor);
    deadLetterService = module.get(DeadLetterService);
    blobService = module.get(AzureBlobService);
    importJobRepo = module.get(getRepositoryToken(ImportJob));
    employeeRepo = module.get(getRepositoryToken(Employee));

    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('process', () => {
    it('should successfully import employees from CSV', async () => {
      const csvContent = `employee_number,first_name,last_name,email,hire_date,phone,department,job_title
EMP001,John,Doe,john@example.com,2024-01-15,555-0100,IT,Developer
EMP002,Jane,Smith,jane@example.com,2024-02-01,555-0101,HR,Manager`;

      const jobData: ImportJobData = {
        importJobId: 'import-1',
        accountId: 'account-1',
        fileUrl: 'local://imports/employees.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-1',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      employeeRepo.find.mockResolvedValue([]);
      employeeRepo.save.mockResolvedValue({} as Employee);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(blobService.downloadFile).toHaveBeenCalledWith('employees.csv', 'imports');
      expect(importJobRepo.update).toHaveBeenCalledWith('import-1', {
        status: 'processing',
        startedAt: expect.any(Date),
      });
      expect(employeeRepo.save).toHaveBeenCalledTimes(1); // Bulk save called once with array of 2
      expect(importJobRepo.update).toHaveBeenCalledWith('import-1', {
        status: 'completed',
        processedRows: 2,
        successCount: 2,
        errorCount: 0,
        errors: null,
        completedAt: expect.any(Date),
      });
      expect(mockJob.updateProgress).toHaveBeenCalled();
    });

    it('should update existing employees instead of creating duplicates', async () => {
      const csvContent = `employee_number,first_name,last_name,email,hire_date,phone,department,job_title
EMP001,John,Doe,john.updated@example.com,2024-01-15,555-0102,Engineering,Senior Dev`;

      const jobData: ImportJobData = {
        importJobId: 'import-2',
        accountId: 'account-1',
        fileUrl: 'local://imports/update.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-2',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      const existingEmployee = {
        id: 'emp-1',
        employeeNumber: 'EMP001',
        email: 'john@example.com',
        phone: '555-0100',
        department: 'IT',
        position: 'Developer',
      } as Employee;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      employeeRepo.find.mockResolvedValue([existingEmployee]);
      employeeRepo.update.mockResolvedValue(undefined as any);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(employeeRepo.find).toHaveBeenCalledWith({
        where: {
          accountId: 'account-1',
          employeeNumber: expect.anything(), // In() operator used
        },
      });
      expect(employeeRepo.update).toHaveBeenCalledWith(
        'emp-1',
        expect.objectContaining({
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.updated@example.com',
          phone: '555-0102',
          department: 'Engineering',
          position: 'Senior Dev',
          hireDate: new Date('2024-01-15'),
        }),
      );
      expect(employeeRepo.save).not.toHaveBeenCalled();
      // GAP-S3-07: audit log must be written for bulk-import updates (SYSTEM actor)
      expect(mockAuditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'employee',
        entityId: 'emp-1',
        actorId: SYSTEM_ACTOR_ID,
        oldValue: {
          firstName: existingEmployee.firstName,
          lastName: existingEmployee.lastName,
          email: 'john@example.com',
          phone: '555-0100',
          department: 'IT',
          position: 'Developer',
        },
        newValue: expect.objectContaining({
          firstName: 'John',
          lastName: 'Doe',
          email: 'john.updated@example.com',
          source: 'bulk_import',
        }),
      });
    });

    it('should validate required fields and track errors', async () => {
      const csvContent = `Employee Number,First Name,Last Name
,John,Doe
EMP002,,Smith
EMP003,Jane,`;

      const jobData: ImportJobData = {
        importJobId: 'import-3',
        accountId: 'account-1',
        fileUrl: 'local://imports/invalid.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-3',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(importJobRepo.update).toHaveBeenCalledWith('import-3', {
        status: 'completed',
        processedRows: 3,
        successCount: 0,
        errorCount: 3,
        errors: [
          { row: 1, error: 'Row 1: Missing email' },
          { row: 2, error: 'Row 2: Missing first name' },
          { row: 3, error: 'Row 3: Missing last name' },
        ],
        completedAt: expect.any(Date),
      });
    });

    it('should reject + sub-address on external domains', async () => {
      const csvContent = `Employee Number,First Name,Last Name,Email
EMP001,John,Doe,john+tag@gmail.com`;

      const jobData: ImportJobData = {
        importJobId: 'import-subaddress',
        accountId: 'account-1',
        fileUrl: 'local://imports/subaddress-email.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-subaddress',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(importJobRepo.update).toHaveBeenCalledWith('import-subaddress', {
        status: 'completed',
        processedRows: 1,
        successCount: 0,
        errorCount: 1,
        errors: [
          {
            row: 1,
            error:
              'Row 1: Email sub-addressing (+) is only permitted for @powervisioneap.com addresses',
          },
        ],
        completedAt: expect.any(Date),
      });
    });

    it('should allow + sub-address on powervisioneap.com', async () => {
      const csvContent = `employee_number,first_name,last_name,email,hire_date
EMP001,John,Doe,john+admin@powervisioneap.com,2024-01-15`;

      const jobData: ImportJobData = {
        importJobId: 'import-subaddress-allowed',
        accountId: 'account-1',
        fileUrl: 'local://imports/subaddress-allowed.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-subaddress-allowed',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      importJobRepo.update.mockResolvedValue(undefined as any);
      employeeRepo.find.mockResolvedValue([]);
      employeeRepo.save.mockResolvedValue({} as Employee);

      await processor.process(mockJob);

      expect(importJobRepo.update).toHaveBeenCalledWith('import-subaddress-allowed', {
        status: 'completed',
        processedRows: 1,
        successCount: 1,
        errorCount: 0,
        errors: null,
        completedAt: expect.any(Date),
      });
    });

    it('should validate email format', async () => {
      const csvContent = `Employee Number,First Name,Last Name,Email
EMP001,John,Doe,invalid-email`;

      const jobData: ImportJobData = {
        importJobId: 'import-4',
        accountId: 'account-1',
        fileUrl: 'local://imports/invalid-email.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-4',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(importJobRepo.update).toHaveBeenCalledWith('import-4', {
        status: 'completed',
        processedRows: 1,
        successCount: 0,
        errorCount: 1,
        errors: [{ row: 1, error: 'Row 1: Invalid email format' }],
        completedAt: expect.any(Date),
      });
    });

    it('should handle database errors gracefully', async () => {
      const csvContent = `employee_number,first_name,last_name,email,hire_date
EMP001,John,Doe,john@example.com,2024-01-15`;

      const jobData: ImportJobData = {
        importJobId: 'import-5',
        accountId: 'account-1',
        fileUrl: 'local://imports/db-error.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-5',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      employeeRepo.find.mockResolvedValue([]);
      employeeRepo.save.mockRejectedValue(new Error('Database connection lost'));
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(importJobRepo.update).toHaveBeenCalledWith('import-5', {
        status: 'completed',
        processedRows: 1,
        successCount: 0,
        errorCount: 1,
        errors: [{ row: 1, error: 'Bulk insert error: Database connection lost' }],
        completedAt: expect.any(Date),
      });
    });

    it('should handle file download failure', async () => {
      const jobData: ImportJobData = {
        importJobId: 'import-6',
        accountId: 'account-1',
        fileUrl: 'local://imports/nonexistent.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-6',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(null);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await expect(processor.process(mockJob)).rejects.toThrow(
        'Failed to download file from blob storage',
      );

      expect(importJobRepo.update).toHaveBeenCalledWith('import-6', {
        status: 'failed',
        errors: [
          { error: 'Failed to download file from blob storage: local://imports/nonexistent.csv' },
        ],
        completedAt: expect.any(Date),
      });
    });

    it('should parse CSV with quoted fields correctly', async () => {
      const csvContent = `employee_number,first_name,last_name,email,hire_date,job_title
EMP001,John,Doe,john@example.com,2024-01-15,"Senior Developer, Team Lead"`;

      const jobData: ImportJobData = {
        importJobId: 'import-7',
        accountId: 'account-1',
        fileUrl: 'local://imports/quoted.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-7',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      employeeRepo.find.mockResolvedValue([]);
      employeeRepo.save.mockResolvedValue({} as Employee);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(employeeRepo.save).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            position: 'Senior Developer, Team Lead',
          }),
        ]),
      );
    });

    it('should handle Azure Blob URL format', async () => {
      const csvContent = `Employee Number,First Name,Last Name
EMP001,John,Doe`;

      const jobData: ImportJobData = {
        importJobId: 'import-8',
        accountId: 'account-1',
        fileUrl: 'https://storageaccount.blob.core.windows.net/imports/file.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-8',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      employeeRepo.find.mockResolvedValue([]);
      employeeRepo.save.mockResolvedValue({} as Employee);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(blobService.downloadFile).toHaveBeenCalledWith('file.csv', 'imports');
    });
  });

  describe('downloadFile edge cases', () => {
    it('should return null for invalid URL format', async () => {
      const jobData: ImportJobData = {
        importJobId: 'import-url-1',
        accountId: 'account-1',
        fileUrl: 'not-a-valid-url',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-url-1',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(null);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await expect(processor.process(mockJob)).rejects.toThrow('Failed to download file');
    });

    it('should return null for Azure URL with less than 2 path parts', async () => {
      const jobData: ImportJobData = {
        importJobId: 'import-url-2',
        accountId: 'account-1',
        fileUrl: 'https://storageaccount.blob.core.windows.net/onlycontainer',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-url-2',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(null);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await expect(processor.process(mockJob)).rejects.toThrow('Failed to download file');
    });

    it('should handle CSV with escaped double-quotes inside quoted fields', async () => {
      const csvContent = `employee_number,first_name,last_name,email,hire_date,job_title
EMP001,John,Doe,john@example.com,2024-01-15,"Senior ""Lead"" Developer"`;

      const jobData: ImportJobData = {
        importJobId: 'import-escape-1',
        accountId: 'account-1',
        fileUrl: 'local://imports/escaped.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-escape-1',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      employeeRepo.find.mockResolvedValue([]);
      employeeRepo.save.mockResolvedValue({} as Employee);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(employeeRepo.save).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            position: 'Senior "Lead" Developer',
          }),
        ]),
      );
    });

    it('should handle CSV with only headers and no data rows', async () => {
      const csvContent = `Employee Number,First Name,Last Name`;

      const jobData: ImportJobData = {
        importJobId: 'import-empty-csv',
        accountId: 'account-1',
        fileUrl: 'local://imports/empty.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-empty-csv',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(employeeRepo.save).not.toHaveBeenCalled();
      expect(importJobRepo.update).toHaveBeenCalledWith(
        'import-empty-csv',
        expect.objectContaining({
          status: 'completed',
          successCount: 0,
          errorCount: 0,
        }),
      );
    });

    it('should handle update of existing employee with missing optional fields', async () => {
      const csvContent = `employee_number,first_name,last_name,email,hire_date
EMP001,John,Updated,john@example.com,2024-01-15`;

      const jobData: ImportJobData = {
        importJobId: 'import-update-opt',
        accountId: 'account-1',
        fileUrl: 'local://imports/update-opt.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-update-opt',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      const existingEmployee = {
        id: 'emp-1',
        employeeNumber: 'EMP001',
        email: 'john@example.com',
        phone: '555-0100',
        department: 'IT',
        position: 'Developer',
      } as Employee;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      employeeRepo.find.mockResolvedValue([existingEmployee]);
      employeeRepo.update.mockResolvedValue(undefined as any);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(employeeRepo.update).toHaveBeenCalledWith(
        'emp-1',
        expect.objectContaining({
          firstName: 'John',
          lastName: 'Updated',
          email: 'john@example.com',
          hireDate: new Date('2024-01-15'),
        }),
      );
    });

    it('should handle individual update errors and track them', async () => {
      const csvContent = `employee_number,first_name,last_name,email,hire_date
EMP001,John,Doe,john@example.com,2024-01-15
EMP002,Jane,Smith,jane@example.com,2024-02-01`;

      const jobData: ImportJobData = {
        importJobId: 'import-update-err',
        accountId: 'account-1',
        fileUrl: 'local://imports/update-err.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-update-err',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      const existingEmployees = [
        { id: 'emp-1', employeeNumber: 'EMP001' } as Employee,
        { id: 'emp-2', employeeNumber: 'EMP002' } as Employee,
      ];

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      employeeRepo.find.mockResolvedValue(existingEmployees);
      employeeRepo.update.mockRejectedValue(new Error('Update constraint violation'));
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(importJobRepo.update).toHaveBeenCalledWith(
        'import-update-err',
        expect.objectContaining({
          status: 'completed',
          errorCount: 2,
          errors: expect.arrayContaining([
            expect.objectContaining({ error: expect.stringContaining('Update error') }),
          ]),
        }),
      );
    });

    it('should handle general processing errors and mark job as failed', async () => {
      const csvContent = `employee_number,first_name,last_name,email,hire_date
EMP001,John,Doe,john@example.com,2024-01-15`;

      const jobData: ImportJobData = {
        importJobId: 'import-general-err',
        accountId: 'account-1',
        fileUrl: 'local://imports/general-err.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-general-err',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      employeeRepo.find.mockImplementation(() => {
        throw new Error('Unexpected database error');
      });
      importJobRepo.update.mockResolvedValue(undefined as any);

      await expect(processor.process(mockJob)).rejects.toThrow('Unexpected database error');

      expect(importJobRepo.update).toHaveBeenCalledWith(
        'import-general-err',
        expect.objectContaining({
          status: 'failed',
          errors: [{ error: 'Unexpected database error' }],
        }),
      );
    });

    it('should auto-generate employeeNumber for rows that omit employee_id', async () => {
      const csvContent = `first_name,last_name,email,hire_date
Alice,Wong,alice.wong@example.com,2024-03-01
Bob,Cruz,bob.cruz@example.com,2024-03-15`;

      const jobData: ImportJobData = {
        importJobId: 'import-autogen',
        accountId: 'account-1',
        fileUrl: 'local://imports/autogen.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-autogen',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      // No existing employees — all rows go to insert path
      employeeRepo.find.mockResolvedValue([]);
      employeeRepo.save.mockResolvedValue({} as Employee);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(employeeRepo.save).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ employeeNumber: expect.stringMatching(/^EMP-[A-Z0-9]{8}$/) }),
          expect.objectContaining({ employeeNumber: expect.stringMatching(/^EMP-[A-Z0-9]{8}$/) }),
        ]),
      );
      expect(importJobRepo.update).toHaveBeenCalledWith(
        'import-autogen',
        expect.objectContaining({ status: 'completed', successCount: 2, errorCount: 0 }),
      );
    });

    it('should require email in import rows', async () => {
      const csvContent = `employee_number,first_name,last_name,hire_date
EMP001,John,Doe,2024-01-15`;

      const jobData: ImportJobData = {
        importJobId: 'import-missing-email',
        accountId: 'account-1',
        fileUrl: 'local://imports/missing-email.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-missing-email',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(importJobRepo.update).toHaveBeenCalledWith(
        'import-missing-email',
        expect.objectContaining({
          status: 'completed',
          errorCount: 1,
          errors: [{ row: 1, error: 'Row 1: Missing email' }],
        }),
      );
    });

    it('should require hire_date in import rows', async () => {
      const csvContent = `employee_number,first_name,last_name,email
EMP001,John,Doe,john@example.com`;

      const jobData: ImportJobData = {
        importJobId: 'import-missing-hiredate',
        accountId: 'account-1',
        fileUrl: 'local://imports/missing-hiredate.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-missing-hiredate',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(importJobRepo.update).toHaveBeenCalledWith(
        'import-missing-hiredate',
        expect.objectContaining({
          status: 'completed',
          errorCount: 1,
          errors: [{ row: 1, error: 'Row 1: Missing hire date' }],
        }),
      );
    });

    it('should handle mixed rows — some with employee_id (upsert), some without (auto-gen insert)', async () => {
      const csvContent = `employee_number,first_name,last_name,email,hire_date
EMP001,John,Existing,john@example.com,2024-01-15
,Alice,New,alice@example.com,2024-03-01`;

      const jobData: ImportJobData = {
        importJobId: 'import-mixed',
        accountId: 'account-1',
        fileUrl: 'local://imports/mixed.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-mixed',
        data: jobData,
        updateProgress: jest.fn(),
      } as unknown as Job<ImportJobData>;

      const existingEmployee = {
        id: 'emp-1',
        employeeNumber: 'EMP001',
        email: 'john@example.com',
      } as Employee;

      blobService.downloadFile.mockResolvedValue(Buffer.from(csvContent, 'utf-8'));
      employeeRepo.find.mockResolvedValue([existingEmployee]);
      employeeRepo.update.mockResolvedValue(undefined as any);
      employeeRepo.save.mockResolvedValue({} as Employee);
      importJobRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      // Existing row: updated via employeeRepo.update
      expect(employeeRepo.update).toHaveBeenCalledWith('emp-1', expect.any(Object));
      // New row without employee_id: inserted with auto-generated number
      expect(employeeRepo.save).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ employeeNumber: expect.stringMatching(/^EMP-[A-Z0-9]{8}$/) }),
        ]),
      );
      expect(importJobRepo.update).toHaveBeenCalledWith(
        'import-mixed',
        expect.objectContaining({ status: 'completed', successCount: 2, errorCount: 0 }),
      );
    });
  }); // end describe('process')

  describe('onFailed', () => {
    it('should send to dead-letter queue after retries exhausted', async () => {
      const jobData: ImportJobData = {
        importJobId: 'import-9',
        accountId: 'account-1',
        fileUrl: 'local://imports/file.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-9',
        data: jobData,
        attemptsMade: 1,
        opts: { attempts: 1 },
      } as unknown as Job<ImportJobData>;

      const error = new Error('Import failed');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'import',
        'job-9',
        jobData,
        'Import failed',
      );
    });

    it('should use default attempts (1) when opts.attempts is not specified', async () => {
      const jobData: ImportJobData = {
        importJobId: 'import-def',
        accountId: 'account-1',
        fileUrl: 'local://imports/file.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-def',
        data: jobData,
        attemptsMade: 1,
        opts: {},
      } as unknown as Job<ImportJobData>;

      const error = new Error('Import failed');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'import',
        'job-def',
        jobData,
        'Import failed',
      );
    });

    it('should handle undefined job.id in onFailed', async () => {
      const jobData: ImportJobData = {
        importJobId: 'import-noid',
        accountId: 'account-1',
        fileUrl: 'local://imports/file.csv',
        type: 'employees',
      };

      const mockJob = {
        id: undefined,
        data: jobData,
        attemptsMade: 1,
        opts: { attempts: 1 },
      } as unknown as Job<ImportJobData>;

      const error = new Error('Failed');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'import',
        '',
        jobData,
        'Failed',
      );
    });

    it('should not send to dead-letter queue if retries not exhausted', async () => {
      const jobData: ImportJobData = {
        importJobId: 'import-10',
        accountId: 'account-1',
        fileUrl: 'local://imports/file.csv',
        type: 'employees',
      };

      const mockJob = {
        id: 'job-10',
        data: jobData,
        attemptsMade: 0,
        opts: { attempts: 1 },
      } as unknown as Job<ImportJobData>;

      const error = new Error('Temporary failure');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).not.toHaveBeenCalled();
    });
  });
});
