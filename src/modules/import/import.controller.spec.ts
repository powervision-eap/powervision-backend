import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import { Account } from '@/database/entities';

describe('ImportController', () => {
  let controller: ImportController;
  let service: {
    createJob: jest.Mock;
    findAll: jest.Mock;
    findById: jest.Mock;
  };
  let blobService: { uploadFile: jest.Mock };
  let accountRepo: { findOne: jest.Mock };

  beforeEach(async () => {
    service = {
      createJob: jest.fn(),
      findAll: jest.fn(),
      findById: jest.fn(),
    };
    blobService = { uploadFile: jest.fn() };
    accountRepo = { findOne: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ImportController],
      providers: [
        { provide: ImportService, useValue: service },
        { provide: AzureBlobService, useValue: blobService },
        { provide: getRepositoryToken(Account), useValue: accountRepo },
      ],
    }).compile();

    controller = module.get<ImportController>(ImportController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('createImport', () => {
    const actorId = 'actor-uuid';
    const accountId = 'account-uuid';
    const csvContent =
      'first_name,last_name,email,hire_date\nJohn,Doe,john@example.com,2024-01-01\n';

    function mockRequest(overrides: Partial<{ file: unknown }> = {}) {
      return {
        file:
          overrides.file ??
          jest.fn().mockResolvedValue({
            filename: 'employees.csv',
            mimetype: 'text/csv',
            fields: { accountId: { value: accountId } },
            toBuffer: jest.fn().mockResolvedValue(Buffer.from(csvContent)),
          }),
      } as any;
    }

    it('should upload file and create import job', async () => {
      const account = { id: accountId, companyCode: 'ACME01' };
      accountRepo.findOne.mockResolvedValue(account);
      blobService.uploadFile.mockResolvedValue('local://imports/test.csv');
      service.createJob.mockResolvedValue({ id: 'job-uuid', status: 'pending', totalRows: 1 });

      const result = await controller.createImport(mockRequest(), actorId);

      expect(result).toEqual({ id: 'job-uuid', status: 'pending', totalRows: 1 });
      expect(blobService.uploadFile).toHaveBeenCalledWith(
        expect.stringContaining(`imports/${accountId}/`),
        expect.any(Buffer),
        'imports',
        'text/csv',
      );
      expect(service.createJob).toHaveBeenCalledWith(
        accountId,
        'employees',
        'employees.csv',
        'local://imports/test.csv',
        1,
        actorId,
        'ACME01',
      );
    });

    it('should throw if no file uploaded', async () => {
      const req = mockRequest({ file: jest.fn().mockResolvedValue(null) });
      await expect(controller.createImport(req, actorId)).rejects.toThrow(BadRequestException);
    });

    it('should throw if accountId missing', async () => {
      const req = {
        file: jest.fn().mockResolvedValue({
          filename: 'employees.csv',
          mimetype: 'text/csv',
          fields: {},
          toBuffer: jest.fn().mockResolvedValue(Buffer.from(csvContent)),
        }),
      } as any;
      await expect(controller.createImport(req, actorId)).rejects.toThrow(BadRequestException);
    });

    it('should throw if account not found', async () => {
      accountRepo.findOne.mockResolvedValue(null);
      await expect(controller.createImport(mockRequest(), actorId)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw if file is empty', async () => {
      accountRepo.findOne.mockResolvedValue({ id: accountId, companyCode: null });
      const req = {
        file: jest.fn().mockResolvedValue({
          filename: 'empty.csv',
          mimetype: 'text/csv',
          fields: { accountId: { value: accountId } },
          toBuffer: jest.fn().mockResolvedValue(Buffer.from('')),
        }),
      } as any;
      await expect(controller.createImport(req, actorId)).rejects.toThrow(BadRequestException);
    });

    it('should throw if CSV has no data rows', async () => {
      accountRepo.findOne.mockResolvedValue({ id: accountId, companyCode: null });
      const req = {
        file: jest.fn().mockResolvedValue({
          filename: 'header-only.csv',
          mimetype: 'text/csv',
          fields: { accountId: { value: accountId } },
          toBuffer: jest.fn().mockResolvedValue(Buffer.from('first_name,last_name\n')),
        }),
      } as any;
      await expect(controller.createImport(req, actorId)).rejects.toThrow(BadRequestException);
    });

    it('should pass null companyCode when account has none', async () => {
      accountRepo.findOne.mockResolvedValue({ id: accountId, companyCode: null });
      blobService.uploadFile.mockResolvedValue('local://imports/test.csv');
      service.createJob.mockResolvedValue({ id: 'job-uuid', status: 'pending', totalRows: 1 });

      await controller.createImport(mockRequest(), actorId);

      expect(service.createJob).toHaveBeenCalledWith(
        accountId,
        'employees',
        'employees.csv',
        'local://imports/test.csv',
        1,
        actorId,
        null,
      );
    });
  });

  describe('getJobs', () => {
    it('should list all import jobs', async () => {
      const result = [
        { id: 'job-1', status: 'completed' },
        { id: 'job-2', status: 'pending' },
      ];
      service.findAll.mockResolvedValue(result);

      expect(await controller.getJobs()).toEqual(result);
      expect(service.findAll).toHaveBeenCalled();
    });
  });

  describe('getJob', () => {
    it('should get import job status', async () => {
      const jobId = 'job-uuid';
      const result = {
        id: jobId,
        status: 'completed',
        totalRows: 100,
        processedRows: 100,
        successCount: 95,
        errorCount: 5,
      };
      service.findById.mockResolvedValue(result);

      expect(await controller.getJob(jobId)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(jobId);
    });
  });
});
