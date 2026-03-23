import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { OutlookService } from './outlook.service';
import { ConfidentialClientApplication } from '@azure/msal-node';
import { Client } from '@microsoft/microsoft-graph-client';

jest.mock('@azure/msal-node');
jest.mock('@microsoft/microsoft-graph-client');

describe('OutlookService', () => {
  let service: OutlookService;
  let mockConfigService: Partial<ConfigService>;
  let mockMsalClient: jest.Mocked<ConfidentialClientApplication>;
  let mockGraphClient: any;

  beforeEach(async () => {
    mockMsalClient = {
      acquireTokenByClientCredential: jest.fn().mockResolvedValue({
        accessToken: 'mock-access-token',
      }),
    } as any;

    const mockApi = {
      post: jest.fn().mockResolvedValue({ id: 'event-123' }),
      get: jest.fn().mockResolvedValue({ value: [] }),
      delete: jest.fn().mockResolvedValue({}),
      query: jest.fn().mockReturnThis(),
    };

    mockGraphClient = {
      api: jest.fn().mockReturnValue(mockApi),
    };

    // eslint-disable-next-line no-import-assign
    (ConfidentialClientApplication as jest.Mock) = jest.fn().mockReturnValue(mockMsalClient);

    (Client.init as jest.Mock) = jest.fn().mockReturnValue(mockGraphClient);

    mockConfigService = {
      get: jest.fn((key: string) => {
        const config: Record<string, any> = {
          'azure.graph.clientId': undefined,
          'azure.graph.clientSecret': undefined,
          'azure.graph.tenantId': undefined,
          'app.isProduction': false,
        };
        return config[key];
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [OutlookService, { provide: ConfigService, useValue: mockConfigService }],
    }).compile();

    service = module.get<OutlookService>(OutlookService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should not configure Outlook when credentials are missing', () => {
      expect(ConfidentialClientApplication).not.toHaveBeenCalled();
      expect(Client.init).not.toHaveBeenCalled();
      expect((service as any).isConfigured).toBe(false);
    });

    it('should configure Outlook when credentials are provided', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'azure.graph.clientId': 'client-id-123',
          'azure.graph.clientSecret': 'client-secret-456',
          'azure.graph.tenantId': 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [OutlookService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const configuredService = module.get<OutlookService>(OutlookService);

      expect(ConfidentialClientApplication).toHaveBeenCalledWith({
        auth: {
          clientId: 'client-id-123',
          clientSecret: 'client-secret-456',
          authority: 'https://login.microsoftonline.com/tenant-id-789',
        },
      });
      expect(Client.init).toHaveBeenCalled();
      expect((configuredService as any).isConfigured).toBe(true);
    });

    it('should warn when partial configuration is provided (only clientId)', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'azure.graph.clientId': 'client-id-123',
          'azure.graph.clientSecret': undefined,
          'azure.graph.tenantId': undefined,
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [OutlookService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const partialService = module.get<OutlookService>(OutlookService);

      expect((partialService as any).isConfigured).toBe(false);
      expect(ConfidentialClientApplication).not.toHaveBeenCalled();
    });

    it('should warn when partial configuration is provided (clientId and clientSecret only)', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'azure.graph.clientId': 'client-id-123',
          'azure.graph.clientSecret': 'client-secret-456',
          'azure.graph.tenantId': undefined,
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [OutlookService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const partialService = module.get<OutlookService>(OutlookService);

      expect((partialService as any).isConfigured).toBe(false);
      expect(ConfidentialClientApplication).not.toHaveBeenCalled();
    });
  });

  describe('syncSessionToCalendar - not configured', () => {
    it('should log no-op message when not configured', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');
      const session = {
        providerId: 'provider-123',
        providerEmail: 'provider@example.com',
        employeeName: 'John Doe',
        startTime: new Date('2024-01-15T10:00:00Z'),
        endTime: new Date('2024-01-15T11:00:00Z'),
        mode: 'virtual',
      };

      const result = await service.syncSessionToCalendar(session);

      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('[Outlook no-op] Sync session:'),
      );
      expect(result).toBeNull();
    });
  });

  describe('syncSessionToCalendar - configured', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'azure.graph.clientId': 'client-id-123',
          'azure.graph.clientSecret': 'client-secret-456',
          'azure.graph.tenantId': 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [OutlookService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<OutlookService>(OutlookService);
      (service as any).graphClient = mockGraphClient;
    });

    it('should create calendar event', async () => {
      const session = {
        providerId: 'provider-123',
        providerEmail: 'provider@example.com',
        employeeName: 'John Doe',
        startTime: new Date('2024-01-15T10:00:00Z'),
        endTime: new Date('2024-01-15T11:00:00Z'),
        mode: 'virtual',
      };

      const result = await service.syncSessionToCalendar(session);

      expect(mockGraphClient.api).toHaveBeenCalledWith('/users/provider%40example.com/events');
      expect(result).toBe('event-123');
    });

    it('should create in-person calendar event', async () => {
      const session = {
        providerId: 'provider-123',
        providerEmail: 'provider@example.com',
        employeeName: 'Jane Smith',
        startTime: new Date('2024-01-15T14:00:00Z'),
        endTime: new Date('2024-01-15T15:00:00Z'),
        mode: 'in-person',
      };

      await service.syncSessionToCalendar(session);

      expect(mockGraphClient.api).toHaveBeenCalledWith('/users/provider%40example.com/events');
    });

    it('should handle calendar creation errors', async () => {
      const mockApiError = {
        post: jest.fn().mockRejectedValue(new Error('Calendar API error')),
      };
      mockGraphClient.api = jest.fn().mockReturnValue(mockApiError);

      const session = {
        providerId: 'provider-123',
        providerEmail: 'provider@example.com',
        employeeName: 'John Doe',
        startTime: new Date('2024-01-15T10:00:00Z'),
        endTime: new Date('2024-01-15T11:00:00Z'),
        mode: 'virtual',
      };

      const result = await service.syncSessionToCalendar(session);

      expect(result).toBeNull();
    });
  });

  describe('getProviderCalendar - not configured', () => {
    it('should log no-op message when not configured', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');
      const startDate = new Date('2024-01-15T00:00:00Z');
      const endDate = new Date('2024-01-20T00:00:00Z');

      const result = await service.getProviderCalendar('provider@example.com', startDate, endDate);

      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('[Outlook no-op] Get calendar:'),
      );
      expect(result).toEqual([]);
    });
  });

  describe('getProviderCalendar - configured', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'azure.graph.clientId': 'client-id-123',
          'azure.graph.clientSecret': 'client-secret-456',
          'azure.graph.tenantId': 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [OutlookService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<OutlookService>(OutlookService);
      (service as any).graphClient = mockGraphClient;
    });

    it('should fetch provider calendar events', async () => {
      const mockEvents = [
        { subject: 'Event 1', start: { dateTime: '2024-01-15T10:00:00Z' } },
        { subject: 'Event 2', start: { dateTime: '2024-01-16T14:00:00Z' } },
      ];
      const mockApiGet = {
        query: jest.fn().mockReturnThis(),
        get: jest.fn().mockResolvedValue({ value: mockEvents }),
      };
      mockGraphClient.api = jest.fn().mockReturnValue(mockApiGet);

      const startDate = new Date('2024-01-15T00:00:00Z');
      const endDate = new Date('2024-01-20T00:00:00Z');

      const result = await service.getProviderCalendar('provider@example.com', startDate, endDate);

      expect(mockGraphClient.api).toHaveBeenCalledWith(
        '/users/provider%40example.com/calendarView',
      );
      expect(mockApiGet.query).toHaveBeenCalledWith({
        startDateTime: startDate.toISOString(),
        endDateTime: endDate.toISOString(),
        $select: 'subject,start,end,isOnlineMeeting,showAs,categories',
        $orderby: 'start/dateTime',
      });
      expect(result).toEqual(mockEvents);
    });

    it('should handle calendar fetch errors', async () => {
      const mockApiError = {
        query: jest.fn().mockReturnThis(),
        get: jest.fn().mockRejectedValue(new Error('Calendar API error')),
      };
      mockGraphClient.api = jest.fn().mockReturnValue(mockApiError);

      const startDate = new Date('2024-01-15T00:00:00Z');
      const endDate = new Date('2024-01-20T00:00:00Z');

      const result = await service.getProviderCalendar('provider@example.com', startDate, endDate);

      expect(result).toEqual([]);
    });

    it('should return empty array if value is undefined', async () => {
      const mockApiGet = {
        query: jest.fn().mockReturnThis(),
        get: jest.fn().mockResolvedValue({}),
      };
      mockGraphClient.api = jest.fn().mockReturnValue(mockApiGet);

      const result = await service.getProviderCalendar(
        'provider@example.com',
        new Date(),
        new Date(),
      );

      expect(result).toEqual([]);
    });

    it('should filter out showAs=free and showAs=oof events', async () => {
      const allEvents = [
        { subject: 'Work meeting', showAs: 'busy' },
        { subject: 'Lunch block', showAs: 'free' },
        { subject: 'Vacation', showAs: 'oof' },
        { subject: 'Tentative', showAs: 'tentative' },
      ];
      const mockApiGet = {
        query: jest.fn().mockReturnThis(),
        get: jest.fn().mockResolvedValue({ value: allEvents }),
      };
      mockGraphClient.api = jest.fn().mockReturnValue(mockApiGet);

      const result = await service.getProviderCalendar(
        'provider@example.com',
        new Date(),
        new Date(),
      );

      expect(result).toHaveLength(2);
      expect((result as Array<{ subject: string }>).map((e) => e.subject)).toEqual([
        'Work meeting',
        'Tentative',
      ]);
    });
  });

  describe('deleteCalendarEvent - not configured', () => {
    it('should log no-op message when not configured', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.deleteCalendarEvent('provider@example.com', 'event-123');

      expect(loggerSpy).toHaveBeenCalledWith('[Outlook no-op] Delete event: event-123');
    });
  });

  describe('deleteCalendarEvent - configured', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'azure.graph.clientId': 'client-id-123',
          'azure.graph.clientSecret': 'client-secret-456',
          'azure.graph.tenantId': 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [OutlookService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<OutlookService>(OutlookService);
      (service as any).graphClient = mockGraphClient;
    });

    it('should delete calendar event', async () => {
      const mockApiDelete = {
        delete: jest.fn().mockResolvedValue({}),
      };
      mockGraphClient.api = jest.fn().mockReturnValue(mockApiDelete);

      await service.deleteCalendarEvent('provider@example.com', 'event-123');

      expect(mockGraphClient.api).toHaveBeenCalledWith(
        '/users/provider%40example.com/events/event-123',
      );
      expect(mockApiDelete.delete).toHaveBeenCalled();
    });

    it('should handle calendar delete errors', async () => {
      const mockApiError = {
        delete: jest.fn().mockRejectedValue(new Error('Delete failed')),
      };
      mockGraphClient.api = jest.fn().mockReturnValue(mockApiError);

      await expect(
        service.deleteCalendarEvent('provider@example.com', 'event-123'),
      ).resolves.not.toThrow();
    });
  });

  describe('authProvider callback', () => {
    it('should acquire token successfully via authProvider', async () => {
      let capturedAuthProvider: any;

      (Client.init as jest.Mock) = jest.fn().mockImplementation((options: any) => {
        capturedAuthProvider = options.authProvider;
        return mockGraphClient;
      });

      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'azure.graph.clientId': 'client-id-123',
          'azure.graph.clientSecret': 'client-secret-456',
          'azure.graph.tenantId': 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [OutlookService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      module.get<OutlookService>(OutlookService);

      expect(capturedAuthProvider).toBeDefined();

      // Call the authProvider callback (non-async, uses .then/.catch internally)
      const done = jest.fn();
      capturedAuthProvider(done);
      await new Promise(process.nextTick);

      expect(mockMsalClient.acquireTokenByClientCredential).toHaveBeenCalledWith({
        scopes: ['https://graph.microsoft.com/.default'],
      });
      expect(done).toHaveBeenCalledWith(null, 'mock-access-token');
    });

    it('should handle null result from acquireTokenByClientCredential', async () => {
      let capturedAuthProvider: any;

      mockMsalClient.acquireTokenByClientCredential = jest.fn().mockResolvedValue(null);

      (Client.init as jest.Mock) = jest.fn().mockImplementation((options: any) => {
        capturedAuthProvider = options.authProvider;
        return mockGraphClient;
      });

      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'azure.graph.clientId': 'client-id-123',
          'azure.graph.clientSecret': 'client-secret-456',
          'azure.graph.tenantId': 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [OutlookService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      module.get<OutlookService>(OutlookService);

      const done = jest.fn();
      capturedAuthProvider(done);
      await new Promise(process.nextTick);

      expect(done).toHaveBeenCalledWith(expect.any(Error), '');
    });

    it('should handle error in acquireTokenByClientCredential', async () => {
      let capturedAuthProvider: any;

      const authError = new Error('Auth failed');
      mockMsalClient.acquireTokenByClientCredential = jest.fn().mockRejectedValue(authError);

      (Client.init as jest.Mock) = jest.fn().mockImplementation((options: any) => {
        capturedAuthProvider = options.authProvider;
        return mockGraphClient;
      });

      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'azure.graph.clientId': 'client-id-123',
          'azure.graph.clientSecret': 'client-secret-456',
          'azure.graph.tenantId': 'tenant-id-789',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [OutlookService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      module.get<OutlookService>(OutlookService);

      const done = jest.fn();
      capturedAuthProvider(done);
      await new Promise(process.nextTick);

      expect(done).toHaveBeenCalledWith(authError, '');
    });
  });
});
