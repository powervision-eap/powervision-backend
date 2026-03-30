import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { DeadLetterService } from './dead-letter.service';
import { QueueServiceClient, QueueClient } from '@azure/storage-queue';

jest.mock('@azure/storage-queue');

describe('DeadLetterService', () => {
  let service: DeadLetterService;
  let mockConfigService: Partial<ConfigService>;
  let mockQueueServiceClient: jest.Mocked<QueueServiceClient>;
  let mockQueueClient: jest.Mocked<QueueClient>;

  beforeEach(async () => {
    mockQueueClient = {
      createIfNotExists: jest.fn().mockResolvedValue({}),
      sendMessage: jest.fn().mockResolvedValue({}),
    } as any;

    mockQueueServiceClient = {
      getQueueClient: jest.fn().mockReturnValue(mockQueueClient),
    } as any;

    (QueueServiceClient.fromConnectionString as jest.Mock) = jest
      .fn()
      .mockReturnValue(mockQueueServiceClient);

    mockConfigService = {
      get: jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'development',
        };
        return config[key];
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
    }).compile();

    service = module.get<DeadLetterService>(DeadLetterService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should initialize in development mode', () => {
      expect(mockConfigService.get).toHaveBeenCalledWith('app.nodeEnv');
      expect(QueueServiceClient.fromConnectionString).not.toHaveBeenCalled();
    });

    it('should initialize in production mode with connection string', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING:
            'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key',
        };
        return config[key];
      });

      await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      await new Promise((resolve) => setTimeout(resolve, 10)); // Allow async initialization

      expect(QueueServiceClient.fromConnectionString).toHaveBeenCalledWith(
        'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key',
      );
    });

    it('should warn when connection string is missing in production', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING: undefined,
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      module.get<DeadLetterService>(DeadLetterService);

      expect(QueueServiceClient.fromConnectionString).not.toHaveBeenCalled();
    });
  });

  describe('sendToDeadLetter - development mode', () => {
    it('should log dead letter message to console', async () => {
      const loggerErrorSpy = jest.spyOn((service as any).logger, 'error');
      const loggerDebugSpy = jest.spyOn((service as any).logger, 'debug');

      await service.sendToDeadLetter(
        'email-queue',
        'job-123',
        { to: 'user@example.com', subject: 'Test' },
        'SMTP connection failed',
      );

      expect(loggerErrorSpy).toHaveBeenCalledWith(
        'Dead letter: queue=email-queue jobId=job-123 error=SMTP connection failed',
      );
      expect(loggerDebugSpy).toHaveBeenCalledWith(
        'Dead letter message (dev):',
        expect.stringContaining('email-queue'),
      );
    });

    it('should handle complex data objects', async () => {
      const complexData = {
        nested: {
          array: [1, 2, 3],
          object: { key: 'value' },
        },
      };

      await expect(
        service.sendToDeadLetter('test-queue', 'job-456', complexData, 'Test error'),
      ).resolves.not.toThrow();
    });
  });

  describe('sendToDeadLetter - production mode', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING:
            'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);
      (service as any).queueServiceClient = mockQueueServiceClient;
    });

    it('should send dead letter message to Azure Queue Storage', async () => {
      const queueName = 'email-queue';
      const jobId = 'job-123';
      const data = { to: 'user@example.com', subject: 'Test' };
      const errorMessage = 'SMTP connection failed';

      await service.sendToDeadLetter(queueName, jobId, data, errorMessage);

      expect(mockQueueServiceClient.getQueueClient).toHaveBeenCalledWith('dead-letters');
      expect(mockQueueClient.sendMessage).toHaveBeenCalledWith(
        expect.any(String), // base64 encoded message
      );

      // Verify the encoded message
      const encodedMessage = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decodedMessage = JSON.parse(Buffer.from(encodedMessage, 'base64').toString('utf-8'));

      expect(decodedMessage).toMatchObject({
        queueName,
        jobId,
        data: { to: 'user@example.com', subject: 'Test' }, // 'to' is not a recognized PII field
        errorMessage,
        failedAt: expect.any(String),
      });
    });

    it('should always log errors even in production', async () => {
      const loggerErrorSpy = jest.spyOn((service as any).logger, 'error');

      await service.sendToDeadLetter('test-queue', 'job-789', { test: 'data' }, 'Test error');

      expect(loggerErrorSpy).toHaveBeenCalledWith(
        'Dead letter: queue=test-queue jobId=job-789 error=Test error',
      );
    });

    it('should handle send errors gracefully', async () => {
      mockQueueClient.sendMessage = jest.fn().mockRejectedValue(new Error('Queue unavailable'));
      const loggerErrorSpy = jest.spyOn((service as any).logger, 'error');

      await expect(
        service.sendToDeadLetter('test-queue', 'job-123', { test: 'data' }, 'Test error'),
      ).resolves.not.toThrow();

      expect(loggerErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to send dead letter'),
      );
    });

    it('should log success message after sending', async () => {
      const loggerLogSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendToDeadLetter('test-queue', 'job-123', { test: 'data' }, 'Test error');

      expect(loggerLogSpy).toHaveBeenCalledWith(
        'Dead letter sent to Azure Queue: test-queue/job-123',
      );
    });
  });

  describe('initializeQueue', () => {
    it('should create queue if not exists on initialization', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING:
            'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);
      (service as any).queueServiceClient = mockQueueServiceClient;

      // initializeQueue is now called in onModuleInit
      await service.onModuleInit();

      expect(mockQueueClient.createIfNotExists).toHaveBeenCalled();
    });

    it('should return early from initializeQueue when queueServiceClient is null', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING: undefined,
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);

      // Call initializeQueue directly — it should return early
      await (service as any).initializeQueue();
      expect(mockQueueClient.createIfNotExists).not.toHaveBeenCalled();
    });

    it('should handle queue creation errors', async () => {
      mockQueueClient.createIfNotExists = jest
        .fn()
        .mockRejectedValue(new Error('Permission denied'));

      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING:
            'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);
      (service as any).queueServiceClient = mockQueueServiceClient;

      await expect(service.sendToDeadLetter('test', 'job-1', {}, 'error')).resolves.not.toThrow();
    });
  });

  describe('queue service client not initialized', () => {
    it('should log to console if queue service client is null in production mode', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING: undefined,
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);
      const loggerDebugSpy = jest.spyOn((service as any).logger, 'debug');

      await service.sendToDeadLetter('test-queue', 'job-123', { test: 'data' }, 'Test error');

      expect(loggerDebugSpy).toHaveBeenCalledWith('Dead letter message (dev):', expect.any(String));
      expect(mockQueueClient.sendMessage).not.toHaveBeenCalled();
    });
  });

  describe('onModuleInit', () => {
    it('should handle initialization errors gracefully', async () => {
      mockQueueClient.createIfNotExists = jest.fn().mockRejectedValue(new Error('Init failed'));

      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING:
            'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);
      (service as any).queueServiceClient = mockQueueServiceClient;

      const loggerErrorSpy = jest.spyOn((service as any).logger, 'error');

      await service.onModuleInit();

      // The error is caught in initializeQueue and logs a different message
      expect(loggerErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to create dead-letter queue'),
      );
    });

    it('should catch errors from initializeQueue', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING:
            'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);
      (service as any).queueServiceClient = mockQueueServiceClient;

      // Mock initializeQueue to throw an error to test onModuleInit's catch block
      jest
        .spyOn(service as any, 'initializeQueue')
        .mockRejectedValue(new Error('Unexpected error'));

      const loggerErrorSpy = jest.spyOn((service as any).logger, 'error');

      await service.onModuleInit();

      // This should hit the catch block in onModuleInit
      expect(loggerErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to initialize dead-letter queue on module init'),
      );
    });

    it('should not attempt initialization when queueServiceClient is null', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'development',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);

      await expect(service.onModuleInit()).resolves.not.toThrow();
      expect(mockQueueClient.createIfNotExists).not.toHaveBeenCalled();
    });
  });

  describe('sanitizeData - PII masking', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING:
            'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);
      (service as any).queueServiceClient = mockQueueServiceClient;
    });

    it('should handle null and undefined data', async () => {
      await service.sendToDeadLetter('test-queue', 'job-1', null, 'Error');
      await service.sendToDeadLetter('test-queue', 'job-2', undefined, 'Error');

      expect(mockQueueClient.sendMessage).toHaveBeenCalledTimes(2);
    });

    it('should handle non-object primitives', async () => {
      await service.sendToDeadLetter('test-queue', 'job-1', 'string data', 'Error');
      await service.sendToDeadLetter('test-queue', 'job-2', 12345, 'Error');
      await service.sendToDeadLetter('test-queue', 'job-3', true, 'Error');

      expect(mockQueueClient.sendMessage).toHaveBeenCalledTimes(3);
    });

    it('should sanitize arrays recursively', async () => {
      const data = [
        { email: 'user@example.com', name: 'Test' },
        { password: 'secret123', data: 'ok' },
      ];

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encodedMessage = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decodedMessage = JSON.parse(Buffer.from(encodedMessage, 'base64').toString('utf-8'));

      expect(decodedMessage.data[0].email).toMatch(/us\*\*\*@example\.com/);
      expect(decodedMessage.data[1].password).toBe('[REDACTED]');
    });

    it('should redact password fields', async () => {
      const data = {
        password: 'secret123',
        passwordHash: 'hash',
        oldPassword: 'old',
        newPassword: 'new',
        data: 'ok',
      };

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encodedMessage = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decodedMessage = JSON.parse(Buffer.from(encodedMessage, 'base64').toString('utf-8'));

      expect(decodedMessage.data.password).toBe('[REDACTED]');
      expect(decodedMessage.data.passwordHash).toBe('[REDACTED]');
      expect(decodedMessage.data.oldPassword).toBe('[REDACTED]');
      expect(decodedMessage.data.newPassword).toBe('[REDACTED]');
      expect(decodedMessage.data.data).toBe('ok');
    });

    it('should mask email addresses', async () => {
      const data = {
        email: 'john.doe@example.com',
        userEmail: 'jane@test.com',
        data: 'ok',
      };

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encodedMessage = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decodedMessage = JSON.parse(Buffer.from(encodedMessage, 'base64').toString('utf-8'));

      expect(decodedMessage.data.email).toMatch(/jo\*\*\*@example\.com/);
      expect(decodedMessage.data.data).toBe('ok');
    });

    it('should mask PII fields', async () => {
      const data = {
        firstName: 'John',
        lastName: 'Doe',
        ssn: '123-45-6789',
        phone: '+1234567890',
        phoneNumber: '555-1234',
        dateOfBirth: '1990-01-01',
        address: '123 Main St',
        accountId: 'safe-data',
      };

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encodedMessage = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decodedMessage = JSON.parse(Buffer.from(encodedMessage, 'base64').toString('utf-8'));

      expect(decodedMessage.data.firstName).toBe('[MASKED]');
      expect(decodedMessage.data.lastName).toBe('[MASKED]');
      expect(decodedMessage.data.ssn).toBe('[MASKED]');
      expect(decodedMessage.data.phone).toBe('[MASKED]');
      expect(decodedMessage.data.phoneNumber).toBe('[MASKED]');
      expect(decodedMessage.data.dateOfBirth).toBe('[MASKED]');
      expect(decodedMessage.data.address).toBe('[MASKED]');
      expect(decodedMessage.data.accountId).toBe('safe-data');
    });

    it('should handle nested objects recursively', async () => {
      const data = {
        user: {
          email: 'test@example.com',
          profile: {
            firstName: 'John',
            settings: {
              password: 'secret',
            },
          },
        },
        metadata: {
          accountId: 'safe',
        },
      };

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encodedMessage = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decodedMessage = JSON.parse(Buffer.from(encodedMessage, 'base64').toString('utf-8'));

      expect(decodedMessage.data.user.email).toMatch(/te\*\*\*@example\.com/);
      expect(decodedMessage.data.user.profile.firstName).toBe('[MASKED]');
      expect(decodedMessage.data.user.profile.settings.password).toBe('[REDACTED]');
      expect(decodedMessage.data.metadata.accountId).toBe('safe');
    });

    it('should handle non-string PII values', async () => {
      const data = {
        firstName: 123, // Non-string PII field should be preserved
        phone: null,
        email: 42, // Non-string email should be preserved
      };

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encodedMessage = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decodedMessage = JSON.parse(Buffer.from(encodedMessage, 'base64').toString('utf-8'));

      expect(decodedMessage.data.firstName).toBe(123);
      expect(decodedMessage.data.phone).toBe(null);
      expect(decodedMessage.data.email).toBe(42);
    });
  });

  describe('maskEmail', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING:
            'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);
      (service as any).queueServiceClient = mockQueueServiceClient;
    });

    it('should mask valid email addresses', async () => {
      // Use exact key 'email' since the sanitizeData only masks keys that match 'email' exactly
      const data = [
        { email: 'john@example.com', name: 'John' },
        { email: 'ab@test.org', name: 'Ab' },
        { email: 'verylongemailaddress@domain.com', name: 'Long' },
      ];

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encodedMessage = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decodedMessage = JSON.parse(Buffer.from(encodedMessage, 'base64').toString('utf-8'));

      expect(decodedMessage.data[0].email).toBe('jo***@example.com');
      expect(decodedMessage.data[1].email).toBe('ab***@test.org');
      expect(decodedMessage.data[2].email).toBe('ve***@domain.com');
    });

    it('should handle invalid email formats', async () => {
      const data = [
        { email: 'a' }, // Too short for pattern
        { email: 'noemail' },
        { email: '@nodomain.com' },
      ];

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encodedMessage = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decodedMessage = JSON.parse(Buffer.from(encodedMessage, 'base64').toString('utf-8'));

      expect(decodedMessage.data[0].email).toBe('[MASKED]');
      expect(decodedMessage.data[1].email).toBe('[MASKED]');
      expect(decodedMessage.data[2].email).toBe('[MASKED]');
    });

    it('should handle null and empty email values', async () => {
      const data = [{ email: null }, { email: '' }, { email: undefined }];

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encodedMessage = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decodedMessage = JSON.parse(Buffer.from(encodedMessage, 'base64').toString('utf-8'));

      // null and undefined pass through sanitizeData unchanged for non-object types
      expect(decodedMessage.data[0].email).toBe(null);
      expect(decodedMessage.data[1].email).toBe('[MASKED]');
      expect(decodedMessage.data[2].email).toBe(undefined);
    });
  });

  describe('scrubHtmlSecrets - HTML body sanitization', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          AZURE_QUEUE_CONNECTION_STRING:
            'DefaultEndpointsProtocol=https;AccountName=test;AccountKey=key',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [DeadLetterService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      service = module.get<DeadLetterService>(DeadLetterService);
      (service as any).queueServiceClient = mockQueueServiceClient;
    });

    it('should redact temp passwords in <strong> tags within htmlContent', async () => {
      const data = {
        to: 'user@test.com',
        htmlContent: '<p>Your temporary password is: <strong>eprmCtF32w0FwQL@1Aa</strong></p>',
      };

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encoded = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decoded = JSON.parse(Buffer.from(encoded, 'base64').toString('utf-8'));

      expect(decoded.data.htmlContent).not.toContain('eprmCtF32w0FwQL@1Aa');
      expect(decoded.data.htmlContent).toContain('[REDACTED]');
    });

    it('should redact plain-text password patterns', async () => {
      const data = {
        htmlContent: 'password: s3cr3tP@ss!',
      };

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encoded = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decoded = JSON.parse(Buffer.from(encoded, 'base64').toString('utf-8'));

      expect(decoded.data.htmlContent).not.toContain('s3cr3tP@ss!');
      expect(decoded.data.htmlContent).toContain('[REDACTED]');
    });

    it('should not touch non-HTML fields', async () => {
      const data = {
        subject: 'Welcome — your temporary password is inside',
        someField: 'password: visible here (not an html body field)',
      };

      await service.sendToDeadLetter('test-queue', 'job-1', data, 'Error');

      const encoded = (mockQueueClient.sendMessage as jest.Mock).mock.calls[0][0];
      const decoded = JSON.parse(Buffer.from(encoded, 'base64').toString('utf-8'));

      // subject is not in the htmlBodyFields list, so it passes through
      expect(decoded.data.subject).toBe('Welcome — your temporary password is inside');
      // someField is also not in the list
      expect(decoded.data.someField).toContain('visible here');
    });
  });
});
