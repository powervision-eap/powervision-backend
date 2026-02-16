import { Test, TestingModule } from '@nestjs/testing';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';

describe('ImportController', () => {
  let controller: ImportController;
  let service: {
    createJob: jest.Mock;
    findByAccount: jest.Mock;
    findById: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      createJob: jest.fn(),
      findByAccount: jest.fn(),
      findById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ImportController],
      providers: [{ provide: ImportService, useValue: service }],
    }).compile();

    controller = module.get<ImportController>(ImportController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('createImport', () => {
    it('should start employee bulk import', async () => {
      const dto = {
        accountId: 'account-uuid',
        type: 'employees',
        fileName: 'employees.csv',
        totalRows: 100,
      };
      const actorId = 'actor-uuid';
      const result = {
        id: 'job-uuid',
        status: 'pending',
        totalRows: 100,
      };
      service.createJob.mockResolvedValue(result as any);

      expect(await controller.createImport(dto, actorId)).toEqual(result);
      expect(service.createJob).toHaveBeenCalledWith(
        dto.accountId,
        dto.type,
        dto.fileName,
        null,
        dto.totalRows,
        actorId,
      );
    });

    it('should start dependent bulk import', async () => {
      const dto = {
        accountId: 'account-uuid',
        type: 'dependents',
        fileName: 'dependents.xlsx',
        totalRows: 50,
      };
      const actorId = 'actor-uuid';
      const result = {
        id: 'job-uuid',
        status: 'pending',
        totalRows: 50,
      };
      service.createJob.mockResolvedValue(result as any);

      expect(await controller.createImport(dto, actorId)).toEqual(result);
      expect(service.createJob).toHaveBeenCalledWith(
        dto.accountId,
        dto.type,
        dto.fileName,
        null,
        dto.totalRows,
        actorId,
      );
    });
  });

  describe('getJobs', () => {
    it('should list import jobs by account', async () => {
      const accountId = 'account-uuid';
      const result = [
        { id: 'job-1', status: 'completed' },
        { id: 'job-2', status: 'pending' },
      ];
      service.findByAccount.mockResolvedValue(result as any);

      expect(await controller.getJobs(accountId)).toEqual(result);
      expect(service.findByAccount).toHaveBeenCalledWith(accountId);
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
        failureCount: 5,
      };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.getJob(jobId)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(jobId);
    });
  });
});
