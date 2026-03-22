import { Test, TestingModule } from '@nestjs/testing';
import { ExportController } from './export.controller';
import { ExportService } from './export.service';

describe('ExportController', () => {
  let controller: ExportController;
  let service: {
    exportEmployees: jest.Mock;
    exportCases: jest.Mock;
    queueExport: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      exportEmployees: jest.fn(),
      exportCases: jest.fn(),
      queueExport: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ExportController],
      providers: [{ provide: ExportService, useValue: service }],
    }).compile();

    controller = module.get<ExportController>(ExportController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('exportEmployees', () => {
    it('should export employees as CSV', async () => {
      const accountId = 'account-uuid';
      const format = 'csv';
      const result = {
        buffer: Buffer.from('data'),
        contentType: 'text/csv',
        filename: 'employees.csv',
      };
      service.exportEmployees.mockResolvedValue(result);

      const mockReply = {
        header: jest.fn().mockReturnThis(),
        send: jest.fn(),
      };

      await controller.exportEmployees(accountId, undefined, format, mockReply as any);

      expect(service.exportEmployees).toHaveBeenCalledWith(accountId, 'csv', undefined);
      expect(mockReply.header).toHaveBeenCalledWith('Content-Type', result.contentType);
      expect(mockReply.header).toHaveBeenCalledWith(
        'Content-Disposition',
        `attachment; filename="${result.filename}"`,
      );
      expect(mockReply.send).toHaveBeenCalledWith(result.buffer);
    });

    it('should export employees as XLSX', async () => {
      const accountId = 'account-uuid';
      const format = 'xlsx';
      const result = {
        buffer: Buffer.from('data'),
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'employees.xlsx',
      };
      service.exportEmployees.mockResolvedValue(result);

      const mockReply = {
        header: jest.fn().mockReturnThis(),
        send: jest.fn(),
      };

      await controller.exportEmployees(accountId, undefined, format, mockReply as any);

      expect(service.exportEmployees).toHaveBeenCalledWith(accountId, 'xlsx', undefined);
      expect(mockReply.header).toHaveBeenCalledWith('Content-Type', result.contentType);
    });

    it('should default to CSV format', async () => {
      const accountId = 'account-uuid';
      const result = {
        buffer: Buffer.from('data'),
        contentType: 'text/csv',
        filename: 'employees.csv',
      };
      service.exportEmployees.mockResolvedValue(result);

      const mockReply = {
        header: jest.fn().mockReturnThis(),
        send: jest.fn(),
      };

      await controller.exportEmployees(accountId, undefined, undefined, mockReply as any);

      expect(service.exportEmployees).toHaveBeenCalledWith(accountId, 'csv', undefined);
    });

    it('should filter by status when provided', async () => {
      const accountId = 'account-uuid';
      const result = {
        buffer: Buffer.from('data'),
        contentType: 'text/csv',
        filename: 'employees.csv',
      };
      service.exportEmployees.mockResolvedValue(result);

      const mockReply = {
        header: jest.fn().mockReturnThis(),
        send: jest.fn(),
      };

      await controller.exportEmployees(accountId, 'active', undefined, mockReply as any);

      expect(service.exportEmployees).toHaveBeenCalledWith(accountId, 'csv', 'active');
    });
  });

  describe('exportCases', () => {
    it('should export cases as CSV', async () => {
      const accountId = 'account-uuid';
      const format = 'csv';
      const result = {
        buffer: Buffer.from('data'),
        contentType: 'text/csv',
        filename: 'cases.csv',
      };
      service.exportCases.mockResolvedValue(result);

      const mockReply = {
        header: jest.fn().mockReturnThis(),
        send: jest.fn(),
      };

      await controller.exportCases(accountId, format, mockReply as any);

      expect(service.exportCases).toHaveBeenCalledWith(accountId, 'csv');
      expect(mockReply.header).toHaveBeenCalledWith('Content-Type', result.contentType);
      expect(mockReply.header).toHaveBeenCalledWith(
        'Content-Disposition',
        `attachment; filename="${result.filename}"`,
      );
      expect(mockReply.send).toHaveBeenCalledWith(result.buffer);
    });

    it('should default to CSV format when not specified', async () => {
      const accountId = 'account-uuid';
      const result = {
        buffer: Buffer.from('data'),
        contentType: 'text/csv',
        filename: 'cases.csv',
      };
      service.exportCases.mockResolvedValue(result);

      const mockReply = {
        header: jest.fn().mockReturnThis(),
        send: jest.fn(),
      };

      await controller.exportCases(accountId, undefined, mockReply as any);

      expect(service.exportCases).toHaveBeenCalledWith(accountId, 'csv');
    });
  });

  describe('queueExport', () => {
    it('should queue large export for background processing', async () => {
      const body = {
        type: 'employees',
        format: 'xlsx',
        filters: { accountId: 'account-uuid' },
      };
      const result = { jobId: 'job-uuid', status: 'queued' };
      service.queueExport.mockResolvedValue(result as any);

      expect(await controller.queueExport(body)).toEqual(result);
      expect(service.queueExport).toHaveBeenCalledWith(body.type, body.format, body.filters);
    });

    it('should queue export without filters', async () => {
      const body = {
        type: 'cases',
        format: 'csv',
      };
      const result = { jobId: 'job-uuid', status: 'queued' };
      service.queueExport.mockResolvedValue(result as any);

      expect(await controller.queueExport(body)).toEqual(result);
      expect(service.queueExport).toHaveBeenCalledWith(body.type, body.format, {});
    });
  });
});
