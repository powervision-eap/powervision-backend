import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { NotFoundException } from '@nestjs/common';
import { ImportService } from './import.service';
import { ImportJob } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import {
  createMockRepository,
  createMockQueue,
  createMockAuditService,
} from '../../../test/utils/test-helpers';
import { SYSTEM_ACTOR_ID } from '@/common/constants/system.constants';

describe('ImportService', () => {
  let service: ImportService;
  let importJobRepository: ReturnType<typeof createMockRepository>;
  let importQueue: ReturnType<typeof createMockQueue>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    importJobRepository = createMockRepository();
    importQueue = createMockQueue();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ImportService,
        {
          provide: getRepositoryToken(ImportJob),
          useValue: importJobRepository,
        },
        {
          provide: getQueueToken('import'),
          useValue: importQueue,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
      ],
    }).compile();

    service = module.get<ImportService>(ImportService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createJob', () => {
    it('should create an import job and queue a process-import job', async () => {
      const accountId = 'account-uuid';
      const type = 'employees';
      const fileName = 'employees.csv';
      const fileUrl = 'https://storage.blob.core.windows.net/imports/employees.csv';
      const totalRows = 100;
      const actorId = 'user-uuid';

      const mockJob: Partial<ImportJob> = {
        id: 'import-job-uuid',
        accountId,
        type,
        fileName,
        fileUrl,
        totalRows,
        status: 'pending',
        processedRows: 0,
        successCount: 0,
        errorCount: 0,
        createdBy: actorId,
        createdAt: new Date(),
      };

      importJobRepository.create.mockReturnValue(mockJob);
      importJobRepository.save.mockResolvedValue(mockJob as ImportJob);

      const result = await service.createJob(
        accountId,
        type,
        fileName,
        fileUrl,
        totalRows,
        actorId,
      );

      expect(importJobRepository.create).toHaveBeenCalledWith({
        accountId,
        type,
        fileName,
        fileUrl,
        totalRows,
        createdBy: actorId,
      });
      expect(importJobRepository.save).toHaveBeenCalledWith(mockJob);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'import_job',
          entityId: mockJob.id,
          actorId,
        }),
      );
      expect(importQueue.add).toHaveBeenCalledWith('process-import', {
        importJobId: mockJob.id,
        accountId,
        type,
        fileUrl,
        companyCode: null,
      });
      expect(result).toEqual(mockJob);
    });

    it('should handle queue failure gracefully', async () => {
      const mockJob: Partial<ImportJob> = {
        id: 'import-job-uuid',
        accountId: 'account-uuid',
      };

      importJobRepository.create.mockReturnValue(mockJob);
      importJobRepository.save.mockResolvedValue(mockJob as ImportJob);
      importQueue.add.mockRejectedValue(new Error('Queue error'));

      await expect(
        service.createJob('account-uuid', 'employees', 'file.csv', 'url', 100, 'user-uuid'),
      ).rejects.toThrow('Queue error');
    });
  });

  describe('findById', () => {
    it('should return an import job by id', async () => {
      const mockJob: Partial<ImportJob> = {
        id: 'import-job-uuid',
        accountId: 'account-uuid',
        type: 'employees',
        status: 'completed',
      };

      importJobRepository.findOne.mockResolvedValue(mockJob as ImportJob);

      const result = await service.findById('import-job-uuid');

      expect(importJobRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'import-job-uuid' },
      });
      expect(result).toEqual(mockJob);
    });

    it('should throw NotFoundException when job not found', async () => {
      importJobRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('non-existent-id')).rejects.toThrow(NotFoundException);
      await expect(service.findById('non-existent-id')).rejects.toThrow(
        'Import job non-existent-id not found',
      );
    });
  });

  describe('findByAccount', () => {
    it('should return import jobs for an account ordered by createdAt DESC', async () => {
      const accountId = 'account-uuid';
      const mockJobs: Partial<ImportJob>[] = [
        {
          id: 'job-1',
          accountId,
          createdAt: new Date('2026-02-10'),
          type: 'employees',
        },
        {
          id: 'job-2',
          accountId,
          createdAt: new Date('2026-02-09'),
          type: 'cases',
        },
      ];

      importJobRepository.find.mockResolvedValue(mockJobs as ImportJob[]);

      const result = await service.findByAccount(accountId);

      expect(importJobRepository.find).toHaveBeenCalledWith({
        where: { accountId },
        order: { createdAt: 'DESC' },
        take: 50,
      });
      expect(result).toEqual(mockJobs);
    });

    it('should return empty array when no jobs found', async () => {
      importJobRepository.find.mockResolvedValue([]);

      const result = await service.findByAccount('account-uuid');

      expect(result).toEqual([]);
    });

    it('should limit results to 50 jobs', async () => {
      const mockJobs = Array(60)
        .fill(null)
        .map((_, i) => ({
          id: `job-${i}`,
          accountId: 'account-uuid',
        }));

      importJobRepository.find.mockResolvedValue(mockJobs.slice(0, 50) as ImportJob[]);

      const result = await service.findByAccount('account-uuid');

      expect(importJobRepository.find).toHaveBeenCalledWith(expect.objectContaining({ take: 50 }));
      expect(result.length).toBeLessThanOrEqual(50);
    });
  });

  describe('updateProgress', () => {
    it('should update import job progress without errors', async () => {
      const jobId = 'import-job-uuid';
      const processedRows = 50;
      const successCount = 45;
      const errorCount = 5;

      importJobRepository.update.mockResolvedValue({ affected: 1 } as any);

      await service.updateProgress(jobId, processedRows, successCount, errorCount);

      expect(importJobRepository.update).toHaveBeenCalledWith(jobId, {
        processedRows,
        successCount,
        errorCount,
        errors: null,
        status: 'processing',
        startedAt: expect.any(Date),
      });
    });

    it('should update import job progress with errors', async () => {
      const jobId = 'import-job-uuid';
      const processedRows = 50;
      const successCount = 45;
      const errorCount = 5;
      const errors = [
        { row: 10, error: 'Invalid email' },
        { row: 25, error: 'Missing required field' },
      ];

      importJobRepository.update.mockResolvedValue({ affected: 1 } as any);

      await service.updateProgress(jobId, processedRows, successCount, errorCount, errors);

      expect(importJobRepository.update).toHaveBeenCalledWith(jobId, {
        processedRows,
        successCount,
        errorCount,
        errors,
        status: 'processing',
        startedAt: expect.any(Date),
      });
    });

    it('should handle update failure', async () => {
      importJobRepository.update.mockResolvedValue({ affected: 0 } as any);

      await expect(service.updateProgress('non-existent-id', 50, 45, 5)).resolves.not.toThrow();
    });
  });

  describe('complete', () => {
    it('should mark import job as completed', async () => {
      const jobId = 'import-job-uuid';
      const completedAt = expect.any(Date);

      importJobRepository.update.mockResolvedValue({ affected: 1 } as any);

      await service.complete(jobId);

      expect(importJobRepository.update).toHaveBeenCalledWith(jobId, {
        status: 'completed',
        completedAt,
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'import_job',
          entityId: jobId,
          actorId: SYSTEM_ACTOR_ID,
          newValue: { status: 'completed' },
        }),
      );
    });

    it('should set completedAt timestamp', async () => {
      const jobId = 'import-job-uuid';
      const beforeCall = new Date();

      importJobRepository.update.mockResolvedValue({ affected: 1 } as any);

      await service.complete(jobId);

      const callArgs = importJobRepository.update.mock.calls[0][1];
      expect(callArgs.completedAt).toBeInstanceOf(Date);
      expect(callArgs.completedAt.getTime()).toBeGreaterThanOrEqual(beforeCall.getTime());
    });
  });

  describe('fail', () => {
    it('should mark import job as failed with errors', async () => {
      const jobId = 'import-job-uuid';
      const errors = [
        { row: 1, error: 'Database error' },
        { row: 2, error: 'Validation failed' },
      ];
      const completedAt = expect.any(Date);

      importJobRepository.update.mockResolvedValue({ affected: 1 } as any);

      await service.fail(jobId, errors);

      expect(importJobRepository.update).toHaveBeenCalledWith(jobId, {
        status: 'failed',
        errors,
        completedAt,
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'import_job',
          entityId: jobId,
          actorId: SYSTEM_ACTOR_ID,
          newValue: { status: 'failed', errorCount: errors.length },
        }),
      );
    });

    it('should handle empty errors array', async () => {
      const jobId = 'import-job-uuid';
      const errors: any[] = [];

      importJobRepository.update.mockResolvedValue({ affected: 1 } as any);

      await service.fail(jobId, errors);

      expect(importJobRepository.update).toHaveBeenCalledWith(jobId, {
        status: 'failed',
        errors: [],
        completedAt: expect.any(Date),
      });
    });

    it('should set completedAt timestamp on failure', async () => {
      const jobId = 'import-job-uuid';
      const errors = [{ row: 1, error: 'Critical error' }];
      const beforeCall = new Date();

      importJobRepository.update.mockResolvedValue({ affected: 1 } as any);

      await service.fail(jobId, errors);

      const callArgs = importJobRepository.update.mock.calls[0][1];
      expect(callArgs.completedAt).toBeInstanceOf(Date);
      expect(callArgs.completedAt.getTime()).toBeGreaterThanOrEqual(beforeCall.getTime());
    });
  });
});
