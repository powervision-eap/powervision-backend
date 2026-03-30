import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AzureNotificationHubsService } from './azure-notification-hubs.service';
import {
  NotificationHubsClient,
  createAppleNotification,
  createFcmV1Notification,
} from '@azure/notification-hubs';

jest.mock('@azure/notification-hubs');

describe('AzureNotificationHubsService', () => {
  let service: AzureNotificationHubsService;
  let mockConfigService: Partial<ConfigService>;
  let mockNotificationHubsClient: jest.Mocked<NotificationHubsClient>;

  beforeEach(async () => {
    mockNotificationHubsClient = {
      sendNotification: jest.fn().mockResolvedValue({}),
    } as any;

    // eslint-disable-next-line no-import-assign
    (NotificationHubsClient as jest.Mock) = jest.fn().mockReturnValue(mockNotificationHubsClient);
    // eslint-disable-next-line no-import-assign
    (createAppleNotification as jest.Mock) = jest.fn((notification) => notification);
    // eslint-disable-next-line no-import-assign
    (createFcmV1Notification as jest.Mock) = jest.fn((notification) => notification);

    mockConfigService = {
      get: jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'development',
        };
        return config[key];
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AzureNotificationHubsService,
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AzureNotificationHubsService>(AzureNotificationHubsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should initialize in development mode', () => {
      expect(mockConfigService.get).toHaveBeenCalledWith('app.nodeEnv');
      expect(NotificationHubsClient).not.toHaveBeenCalled();
    });

    it('should initialize in production mode with connection string', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.notificationHub.connectionString':
            'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=key',
          'azure.notificationHub.hubName': 'powervision-hub',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureNotificationHubsService,
          { provide: ConfigService, useValue: mockConfigService },
        ],
      }).compile();

      module.get<AzureNotificationHubsService>(AzureNotificationHubsService);

      expect(NotificationHubsClient).toHaveBeenCalledWith(
        'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=key',
        'powervision-hub',
      );
    });

    it('should warn when configuration is missing in production', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureNotificationHubsService,
          { provide: ConfigService, useValue: mockConfigService },
        ],
      }).compile();

      module.get<AzureNotificationHubsService>(AzureNotificationHubsService);

      expect(NotificationHubsClient).not.toHaveBeenCalled();
    });

    it('should warn when connection string is set but hub name is missing', async () => {
      // Covers line 34: logger.warn when connectionString exists but hubName is missing
      // Config keys use dotted notation (NestJS ConfigService): azure.notificationHub.*
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.notificationHub.connectionString':
            'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=key',
          'azure.notificationHub.hubName': undefined,
        };
        return config[key];
      });

      const warnSpy = jest.spyOn(Logger.prototype, 'warn');

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureNotificationHubsService,
          { provide: ConfigService, useValue: mockConfigService },
        ],
      }).compile();

      module.get<AzureNotificationHubsService>(AzureNotificationHubsService);

      expect(NotificationHubsClient).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('AZURE_NOTIFICATION_HUB_CONNECTION_STRING is set'),
      );
      warnSpy.mockRestore();
    });

    it('should warn when hub name is set but connection string is missing', async () => {
      // Covers line 38: logger.warn when hubName exists but connectionString is missing
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.notificationHub.connectionString': undefined,
          'azure.notificationHub.hubName': 'powervision-hub',
        };
        return config[key];
      });

      const warnSpy = jest.spyOn(Logger.prototype, 'warn');

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureNotificationHubsService,
          { provide: ConfigService, useValue: mockConfigService },
        ],
      }).compile();

      module.get<AzureNotificationHubsService>(AzureNotificationHubsService);

      expect(NotificationHubsClient).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('AZURE_NOTIFICATION_HUB_NAME is set'),
      );
      warnSpy.mockRestore();
    });
  });

  describe('sendToDevice - development mode', () => {
    it('should log iOS push notification to console', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendToDevice(
        'ios',
        'device-token-12345678901234567890',
        'Test Title',
        'Test Body',
        { key: 'value' },
      );

      expect(loggerSpy).toHaveBeenCalledWith('=== PUSH (DEV MODE) ===');
      expect(loggerSpy).toHaveBeenCalledWith('Platform: ios, Token: device-token-1234567...');
      expect(loggerSpy).toHaveBeenCalledWith('Title: Test Title');
      expect(loggerSpy).toHaveBeenCalledWith('Body: Test Body');
      expect(loggerSpy).toHaveBeenCalledWith('Data: {"key":"value"}');
    });

    it('should log Android push notification to console', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendToDevice(
        'android',
        'device-token-12345678901234567890',
        'Test Title',
        'Test Body',
      );

      expect(loggerSpy).toHaveBeenCalledWith('Platform: android, Token: device-token-1234567...');
    });
  });

  describe('sendToDevice - production mode', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_NOTIFICATION_HUB_CONNECTION_STRING:
            'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=key',
          AZURE_NOTIFICATION_HUB_NAME: 'powervision-hub',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureNotificationHubsService,
          { provide: ConfigService, useValue: mockConfigService },
        ],
      }).compile();

      service = module.get<AzureNotificationHubsService>(AzureNotificationHubsService);
      (service as any).client = mockNotificationHubsClient;
    });

    it('should send iOS push notification via Azure Notification Hubs', async () => {
      const deviceToken = 'ios-device-token';
      const title = 'Test Title';
      const body = 'Test Body';
      const data = { caseId: '123' };

      await service.sendToDevice('ios', deviceToken, title, body, data);

      expect(createAppleNotification).toHaveBeenCalledWith({
        body: JSON.stringify({
          aps: {
            alert: { title, body },
            sound: 'default',
            badge: 1,
          },
          caseId: '123',
        }),
      });
      expect(mockNotificationHubsClient.sendNotification).toHaveBeenCalledWith(expect.anything(), {
        deviceHandle: deviceToken,
      });
    });

    it('should send Android push notification via Azure Notification Hubs', async () => {
      const deviceToken = 'android-device-token';
      const title = 'Test Title';
      const body = 'Test Body';
      const data = { caseId: '123' };

      await service.sendToDevice('android', deviceToken, title, body, data);

      expect(createFcmV1Notification).toHaveBeenCalledWith({
        body: JSON.stringify({
          message: {
            notification: { title, body },
            data,
          },
        }),
      });
      expect(mockNotificationHubsClient.sendNotification).toHaveBeenCalledWith(expect.anything(), {
        deviceHandle: deviceToken,
      });
    });

    it('should handle send errors', async () => {
      mockNotificationHubsClient.sendNotification.mockRejectedValue(new Error('Send failed'));

      await expect(service.sendToDevice('ios', 'device-token', 'Title', 'Body')).rejects.toThrow(
        'Send failed',
      );
    });

    it('should handle missing data parameter', async () => {
      await service.sendToDevice('ios', 'device-token', 'Title', 'Body');

      expect(createAppleNotification).toHaveBeenCalledWith({
        body: expect.stringContaining('"aps"'),
      });
    });

    it('should handle unsupported platform', async () => {
      await expect(
        service.sendToDevice('blackberry', 'device-token', 'Title', 'Body'),
      ).rejects.toThrow('Unsupported platform: blackberry');
    });

    it('should log success message after sending iOS notification', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendToDevice('ios', 'device-token', 'Title', 'Body');

      expect(loggerSpy).toHaveBeenCalledWith('Push sent to iOS device');
    });

    it('should log success message after sending Android notification', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendToDevice('android', 'device-token', 'Title', 'Body');

      expect(loggerSpy).toHaveBeenCalledWith('Push sent to Android device');
    });
  });

  describe('sendToTag - development mode', () => {
    it('should log tag push notification to console', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendToTag('employee-123', 'Test Title', 'Test Body', { key: 'value' });

      expect(loggerSpy).toHaveBeenCalledWith("Push to tag 'employee-123': Test Title — Test Body");
    });
  });

  describe('sendToTag - production mode', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_NOTIFICATION_HUB_CONNECTION_STRING:
            'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=key',
          AZURE_NOTIFICATION_HUB_NAME: 'powervision-hub',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureNotificationHubsService,
          { provide: ConfigService, useValue: mockConfigService },
        ],
      }).compile();

      service = module.get<AzureNotificationHubsService>(AzureNotificationHubsService);
      (service as any).client = mockNotificationHubsClient;
    });

    it('should send push notification to both platforms using tag', async () => {
      const tag = 'employee-123';
      const title = 'Test Title';
      const body = 'Test Body';
      const data = { caseId: '456' };

      await service.sendToTag(tag, title, body, data);

      expect(createAppleNotification).toHaveBeenCalled();
      expect(createFcmV1Notification).toHaveBeenCalled();
      expect(mockNotificationHubsClient.sendNotification).toHaveBeenCalledTimes(2);
      expect(mockNotificationHubsClient.sendNotification).toHaveBeenCalledWith(expect.anything(), {
        tagExpression: tag,
      });
    });

    it('should handle send errors gracefully', async () => {
      mockNotificationHubsClient.sendNotification.mockRejectedValue(new Error('Send failed'));

      await expect(service.sendToTag('tag', 'Title', 'Body')).resolves.not.toThrow();
    });

    it('should handle missing data parameter', async () => {
      await service.sendToTag('employee-123', 'Title', 'Body');

      expect(mockNotificationHubsClient.sendNotification).toHaveBeenCalledTimes(2);
    });
  });

  describe('client not initialized', () => {
    it('should log to console if client is null in production mode', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureNotificationHubsService,
          { provide: ConfigService, useValue: mockConfigService },
        ],
      }).compile();

      service = module.get<AzureNotificationHubsService>(AzureNotificationHubsService);
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendToDevice('ios', 'token', 'Title', 'Body');

      expect(loggerSpy).toHaveBeenCalledWith('=== PUSH (DEV MODE) ===');
      expect(mockNotificationHubsClient.sendNotification).not.toHaveBeenCalled();
    });
  });
});
