import { Test, TestingModule } from '@nestjs/testing';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

describe('ReportsController', () => {
  let controller: ReportsController;
  let service: {
    getDashboardSummary: jest.Mock;
    getUtilizationReport: jest.Mock;
    getDetailedUtilizationReport: jest.Mock;
    getAccountsListing: jest.Mock;
    getAccountReport: jest.Mock;
    getHrDashboard: jest.Mock;
    getEngagementReport: jest.Mock;
    queueExport: jest.Mock;
    getUserSummaryReport: jest.Mock;
    getAccountSummaryReport: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      getDashboardSummary: jest.fn(),
      getUtilizationReport: jest.fn(),
      getDetailedUtilizationReport: jest.fn(),
      getAccountsListing: jest.fn(),
      getAccountReport: jest.fn(),
      getHrDashboard: jest.fn(),
      getEngagementReport: jest.fn(),
      queueExport: jest.fn(),
      getUserSummaryReport: jest.fn(),
      getAccountSummaryReport: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReportsController],
      providers: [{ provide: ReportsService, useValue: service }],
    }).compile();

    controller = module.get<ReportsController>(ReportsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getDashboardSummary', () => {
    it('should return dashboard summary', async () => {
      const result = { totalCases: 100, activeCases: 50 };
      service.getDashboardSummary.mockResolvedValue(result as any);

      expect(await controller.getDashboardSummary()).toEqual(result);
      expect(service.getDashboardSummary).toHaveBeenCalled();
    });
  });

  describe('getUtilizationReport', () => {
    it('should return utilization report without date filters', async () => {
      const result = { utilization: 75 };
      service.getUtilizationReport.mockResolvedValue(result as any);

      expect(await controller.getUtilizationReport()).toEqual(result);
      expect(service.getUtilizationReport).toHaveBeenCalledWith(undefined, undefined);
    });

    it('should return utilization report with date filters', async () => {
      const startDate = '2024-01-01';
      const endDate = '2024-12-31';
      const result = { utilization: 80 };
      service.getUtilizationReport.mockResolvedValue(result as any);

      expect(await controller.getUtilizationReport(startDate, endDate)).toEqual(result);
      expect(service.getUtilizationReport).toHaveBeenCalledWith(
        new Date(startDate),
        new Date(endDate),
      );
    });
  });

  describe('getDetailedUtilizationReport', () => {
    it('should return detailed utilization report', async () => {
      const accountId = 'account-uuid';
      const startDate = '2024-01-01';
      const endDate = '2024-12-31';
      const result = { demographics: {}, trends: [] };
      service.getDetailedUtilizationReport.mockResolvedValue(result as any);

      expect(await controller.getDetailedUtilizationReport(accountId, startDate, endDate)).toEqual(
        result,
      );
      expect(service.getDetailedUtilizationReport).toHaveBeenCalledWith(
        accountId,
        new Date(startDate),
        new Date(endDate),
      );
    });
  });

  describe('getAccountsListing', () => {
    it('should return all accounts listing', async () => {
      const result = [{ id: 'account-uuid', name: 'ACME Corp' }];
      service.getAccountsListing.mockResolvedValue(result as any);

      expect(await controller.getAccountsListing()).toEqual(result);
      expect(service.getAccountsListing).toHaveBeenCalled();
    });
  });

  describe('getAccountReport', () => {
    it('should return account report', async () => {
      const accountId = 'account-uuid';
      const result = { cases: 10, sessions: 50, employees: 100 };
      service.getAccountReport.mockResolvedValue(result as any);

      expect(await controller.getAccountReport(accountId)).toEqual(result);
      expect(service.getAccountReport).toHaveBeenCalledWith(accountId);
    });
  });

  describe('getHrDashboard', () => {
    it('should return HR POC dashboard', async () => {
      const accountId = 'account-uuid';
      const result = { totalEmployees: 100, activeCases: 10 };
      service.getHrDashboard.mockResolvedValue(result as any);

      expect(await controller.getHrDashboard(accountId)).toEqual(result);
      expect(service.getHrDashboard).toHaveBeenCalledWith(accountId);
    });
  });

  describe('getEngagementReport', () => {
    it('should return engagement report', async () => {
      const startDate = '2024-01-01';
      const endDate = '2024-12-31';
      const result = { cancellationRate: 5, noShowRate: 3 };
      service.getEngagementReport.mockResolvedValue(result as any);

      expect(await controller.getEngagementReport(startDate, endDate)).toEqual(result);
      expect(service.getEngagementReport).toHaveBeenCalledWith(
        new Date(startDate),
        new Date(endDate),
      );
    });
  });

  describe('queueExport', () => {
    it('should queue report export', async () => {
      const body = { type: 'utilization', format: 'pdf', filters: { accountId: 'account-uuid' } };
      const actorId = 'actor-uuid';
      const result = { jobId: 'job-uuid' };
      service.queueExport.mockResolvedValue(result as any);

      expect(await controller.queueExport(body, actorId)).toEqual(result);
      expect(service.queueExport).toHaveBeenCalledWith(
        body.type,
        body.format,
        body.filters,
        actorId,
      );
    });

    it('should queue export without filters', async () => {
      const body = { type: 'dashboard', format: 'csv' };
      const actorId = 'actor-uuid';
      const result = { jobId: 'job-uuid' };
      service.queueExport.mockResolvedValue(result as any);

      expect(await controller.queueExport(body, actorId)).toEqual(result);
      expect(service.queueExport).toHaveBeenCalledWith(body.type, body.format, {}, actorId);
    });
  });

  describe('getUserSummaryReport', () => {
    it('should return user summary report', async () => {
      const result = { totalEmployees: 100, activeEmployees: 80, inactiveEmployees: 20 };
      service.getUserSummaryReport.mockResolvedValue(result as any);

      expect(await controller.getUserSummaryReport()).toEqual(result);
      expect(service.getUserSummaryReport).toHaveBeenCalled();
    });
  });

  describe('getAccountSummaryReport', () => {
    it('should call service with search and status filters', async () => {
      const result = [{ id: 'acc-uuid', name: 'ACME Corp' }];
      service.getAccountSummaryReport.mockResolvedValue(result as any);

      expect(await controller.getAccountSummaryReport('acme', 'active')).toEqual(result);
      expect(service.getAccountSummaryReport).toHaveBeenCalledWith({
        search: 'acme',
        status: 'active',
      });
    });

    it('should call service without filters', async () => {
      const result: any[] = [];
      service.getAccountSummaryReport.mockResolvedValue(result);

      expect(await controller.getAccountSummaryReport()).toEqual(result);
      expect(service.getAccountSummaryReport).toHaveBeenCalledWith({
        search: undefined,
        status: undefined,
      });
    });
  });
});
