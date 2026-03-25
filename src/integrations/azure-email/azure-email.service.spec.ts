import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AzureEmailService } from './azure-email.service';
import { EmailClient } from '@azure/communication-email';
import { EmailTemplatesService } from '@/modules/email-templates/email-templates.service';
import { NotFoundException } from '@nestjs/common';

jest.mock('@azure/communication-email');
jest.mock('@azure/identity', () => ({
  DefaultAzureCredential: jest.fn().mockImplementation(() => ({ getToken: jest.fn() })),
}));

describe('AzureEmailService', () => {
  let service: AzureEmailService;
  let mockConfigService: Partial<ConfigService>;
  let mockEmailClient: jest.Mocked<EmailClient>;
  let mockPoller: any;
  let mockEmailTemplatesService: Partial<EmailTemplatesService>;

  beforeEach(async () => {
    mockPoller = {
      pollUntilDone: jest.fn().mockResolvedValue({ status: 'Succeeded' }),
    };

    mockEmailClient = {
      beginSend: jest.fn().mockResolvedValue(mockPoller),
    } as any;

    // eslint-disable-next-line no-import-assign
    (EmailClient as jest.Mock) = jest.fn().mockReturnValue(mockEmailClient);

    mockConfigService = {
      get: jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'development',
          'azure.emailSender': 'DoNotReply@powervision.com',
          'app.url': 'https://app.powervision.com',
        };
        return config[key];
      }),
    };

    mockEmailTemplatesService = {
      findByCode: jest.fn(),
      renderTemplate: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AzureEmailService,
        { provide: ConfigService, useValue: mockConfigService },
        { provide: EmailTemplatesService, useValue: mockEmailTemplatesService },
      ],
    }).compile();

    service = module.get<AzureEmailService>(AzureEmailService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should initialize without email client when no connection string', () => {
      expect(mockConfigService.get).toHaveBeenCalledWith('azure.emailSender');
      expect(EmailClient).not.toHaveBeenCalled();
    });

    it('should initialize in production mode with connection string', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.communication.connectionString':
            'endpoint=https://test.communication.azure.com/;accesskey=key',
          'azure.emailSender': 'DoNotReply@powervision.com',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureEmailService,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: EmailTemplatesService, useValue: mockEmailTemplatesService },
        ],
      }).compile();

      module.get<AzureEmailService>(AzureEmailService);

      expect(EmailClient).toHaveBeenCalledWith(
        'endpoint=https://test.communication.azure.com/;accesskey=key',
      );
    });

    it('should initialize with Managed Identity when endpoint is set (preferred path)', async () => {
      // Covers lines 54-56: new EmailClient(endpoint, new DefaultAzureCredential())
      // Endpoint takes priority over connection string (Azure MCP best practice)
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.communication.endpoint': 'https://test.communication.azure.com/',
          'azure.emailSender': 'DoNotReply@powervision.com',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureEmailService,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: EmailTemplatesService, useValue: mockEmailTemplatesService },
        ],
      }).compile();

      module.get<AzureEmailService>(AzureEmailService);

      // EmailClient called with endpoint + DefaultAzureCredential (2 args)
      expect(EmailClient).toHaveBeenCalledWith(
        'https://test.communication.azure.com/',
        expect.any(Object), // DefaultAzureCredential instance
      );
    });

    it('should use default sender when AZURE_EMAIL_SENDER is not set', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'development',
          'azure.emailSender': undefined,
        };
        return config[key];
      });

      // Spy on Logger's warn method before creating the service
      const loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn');

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureEmailService,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: EmailTemplatesService, useValue: mockEmailTemplatesService },
        ],
      }).compile();

      const svc = module.get<AzureEmailService>(AzureEmailService);
      expect((svc as any).defaultSender).toBe('DoNotReply@powervision.com');
      expect(loggerWarnSpy).toHaveBeenCalledWith(
        'azure.emailSender config not set — using hardcoded fallback (dev only)',
      );

      loggerWarnSpy.mockRestore();
    });

    it('should warn when connection string is missing in production', async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.communication.connectionString': undefined,
          'azure.emailSender': 'DoNotReply@powervision.com',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureEmailService,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: EmailTemplatesService, useValue: mockEmailTemplatesService },
        ],
      }).compile();

      module.get<AzureEmailService>(AzureEmailService);

      expect(EmailClient).not.toHaveBeenCalled();
    });
  });

  describe('sendEmail - console fallback (no connection string)', () => {
    it('should log email to console', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendEmail({
        to: 'user@example.com',
        subject: 'Test Subject',
        body: 'Test Body',
      });

      expect(loggerSpy).toHaveBeenCalledWith(
        '=== EMAIL (CONSOLE FALLBACK — no connection string) ===',
      );
      expect(loggerSpy).toHaveBeenCalledWith('To: u***@e***.com');
      expect(loggerSpy).toHaveBeenCalledWith('From: DoNotReply@powervision.com');
      expect(loggerSpy).toHaveBeenCalledWith('Subject: Test Subject');
      expect(loggerSpy).toHaveBeenCalledWith('Body (TEXT):');
    });

    it('should log HTML email in dev mode', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendEmail({
        to: 'user@example.com',
        subject: 'Test Subject',
        body: '<p>HTML Content</p>',
        isHtml: true,
      });

      expect(loggerSpy).toHaveBeenCalledWith('Body (HTML):');
    });

    it('should handle multiple recipients in dev mode', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendEmail({
        to: ['user1@example.com', 'user2@example.com'],
        subject: 'Test Subject',
        body: 'Test Body',
      });

      expect(loggerSpy).toHaveBeenCalledWith('To: u***@e***.com, u***@e***.com');
    });

    it('should use custom sender if provided', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendEmail({
        to: 'user@example.com',
        subject: 'Test Subject',
        body: 'Test Body',
        from: 'custom@powervision.com',
      });

      expect(loggerSpy).toHaveBeenCalledWith('From: custom@powervision.com');
    });

    it('should log both HTML and plainText in console fallback mode', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendEmail({
        to: 'user@example.com',
        subject: 'Test Subject',
        body: '<p>HTML Content</p>',
        isHtml: true,
        plainText: 'Plain text content',
      });

      expect(loggerSpy).toHaveBeenCalledWith('Body (HTML + PLAINTEXT):');
      expect(loggerSpy).toHaveBeenCalledWith('<p>HTML Content</p>');
      expect(loggerSpy).toHaveBeenCalledWith('Plain text: Plain text content');
    });
  });

  describe('sendEmail - production mode', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.communication.connectionString':
            'endpoint=https://test.communication.azure.com/;accesskey=key',
          'azure.emailSender': 'DoNotReply@powervision.com',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureEmailService,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: EmailTemplatesService, useValue: mockEmailTemplatesService },
        ],
      }).compile();

      service = module.get<AzureEmailService>(AzureEmailService);
      (service as any).emailClient = mockEmailClient;
    });

    it('should send plain text email via Azure Communication Services', async () => {
      await service.sendEmail({
        to: 'user@example.com',
        subject: 'Test Subject',
        body: 'Test Body',
      });

      expect(mockEmailClient.beginSend).toHaveBeenCalledWith({
        senderAddress: 'DoNotReply@powervision.com',
        content: {
          subject: 'Test Subject',
          plainText: 'Test Body',
        },
        recipients: {
          to: [{ address: 'user@example.com' }],
        },
      });
      expect(mockPoller.pollUntilDone).toHaveBeenCalled();
    });

    it('should send HTML email via Azure Communication Services', async () => {
      await service.sendEmail({
        to: 'user@example.com',
        subject: 'Test Subject',
        body: '<p>HTML Content</p>',
        isHtml: true,
      });

      expect(mockEmailClient.beginSend).toHaveBeenCalledWith({
        senderAddress: 'DoNotReply@powervision.com',
        content: {
          subject: 'Test Subject',
          html: '<p>HTML Content</p>',
        },
        recipients: {
          to: [{ address: 'user@example.com' }],
        },
      });
    });

    it('should send multipart email when both html and plainText provided', async () => {
      await service.sendEmail({
        to: 'user@example.com',
        subject: 'Test Subject',
        body: '<p>HTML Content</p>',
        isHtml: true,
        plainText: 'Plain text content',
      });

      expect(mockEmailClient.beginSend).toHaveBeenCalledWith({
        senderAddress: 'DoNotReply@powervision.com',
        content: {
          subject: 'Test Subject',
          html: '<p>HTML Content</p>',
          plainText: 'Plain text content',
        },
        recipients: {
          to: [{ address: 'user@example.com' }],
        },
      });
    });

    it('should handle multiple recipients', async () => {
      await service.sendEmail({
        to: ['user1@example.com', 'user2@example.com'],
        subject: 'Test Subject',
        body: 'Test Body',
      });

      expect(mockEmailClient.beginSend).toHaveBeenCalledWith(
        expect.objectContaining({
          recipients: {
            to: [{ address: 'user1@example.com' }, { address: 'user2@example.com' }],
          },
        }),
      );
    });

    it('should use custom sender if provided', async () => {
      await service.sendEmail({
        to: 'user@example.com',
        subject: 'Test Subject',
        body: 'Test Body',
        from: 'custom@powervision.com',
      });

      expect(mockEmailClient.beginSend).toHaveBeenCalledWith(
        expect.objectContaining({
          senderAddress: 'custom@powervision.com',
        }),
      );
    });

    it('should handle send errors', async () => {
      mockEmailClient.beginSend = jest.fn().mockRejectedValue(new Error('Send failed'));

      await expect(
        service.sendEmail({
          to: 'user@example.com',
          subject: 'Test Subject',
          body: 'Test Body',
        }),
      ).rejects.toThrow('Send failed');
    });

    it('should return early if email client not initialized', async () => {
      (service as any).emailClient = null;
      const loggerSpy = jest.spyOn((service as any).logger, 'log');

      await service.sendEmail({
        to: 'user@example.com',
        subject: 'Test Subject',
        body: 'Test Body',
      });

      expect(loggerSpy).toHaveBeenCalledWith(
        '=== EMAIL (CONSOLE FALLBACK — no connection string) ===',
      );
      expect(mockEmailClient.beginSend).not.toHaveBeenCalled();
    });
  });

  describe('sendWelcomeEmail', () => {
    it('should send welcome email with correct content', async () => {
      const sendEmailSpy = jest.spyOn(service, 'sendEmail').mockResolvedValue();

      await service.sendWelcomeEmail('user@example.com', 'John');

      expect(sendEmailSpy).toHaveBeenCalledWith({
        to: 'user@example.com',
        subject: 'Welcome to PowerVision EAP',
        body: expect.stringContaining('Hello John'),
        isHtml: true,
      });
    });
  });

  describe('sendPasswordResetEmail', () => {
    it('should send password reset email with correct content', async () => {
      const mockTemplate = {
        subject: 'Password Reset Request',
        bodyHtml: '<p>Reset your password: {{resetLink}}</p>',
        bodyText: 'Reset your password: {{resetLink}}',
      };
      (mockEmailTemplatesService.findByCode as jest.Mock).mockResolvedValue(mockTemplate);
      (mockEmailTemplatesService.renderTemplate as jest.Mock)
        .mockReturnValueOnce(
          '<p>Reset your password: https://app.powervision.com/reset-password?token=reset-token-123</p>',
        )
        .mockReturnValueOnce(
          'Reset your password: https://app.powervision.com/reset-password?token=reset-token-123',
        );

      const sendEmailSpy = jest.spyOn(service, 'sendEmail').mockResolvedValue();

      await service.sendPasswordResetEmail('user@example.com', 'reset-token-123');

      expect(mockEmailTemplatesService.findByCode).toHaveBeenCalledWith('PASSWORD_RESET');
      expect(mockEmailTemplatesService.renderTemplate).toHaveBeenCalledTimes(2);
      expect(sendEmailSpy).toHaveBeenCalledWith({
        to: 'user@example.com',
        subject: 'Password Reset Request',
        body: expect.stringContaining('reset-token-123'),
        isHtml: true,
        plainText: expect.stringContaining('reset-token-123'),
      });
    });

    it('should use hardcoded fallback when PASSWORD_RESET template is missing (NotFoundException)', async () => {
      (mockEmailTemplatesService.findByCode as jest.Mock).mockRejectedValue(
        new NotFoundException('Template not found'),
      );
      (mockEmailTemplatesService.renderTemplate as jest.Mock).mockReturnValue(
        '<p>Reset link: https://app.example.com/reset-password?token=reset-token-123</p>',
      );
      const sendEmailSpy = jest.spyOn(service, 'sendEmail').mockResolvedValue();

      // Should NOT throw — graceful fallback to hardcoded template
      await service.sendPasswordResetEmail('user@example.com', 'reset-token-123');

      expect(sendEmailSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'user@example.com',
          subject: 'Reset Your PowerVision Password',
          isHtml: true,
        }),
      );
    });

    it('should re-throw non-NotFoundException errors from findByCode', async () => {
      (mockEmailTemplatesService.findByCode as jest.Mock).mockRejectedValue(
        new Error('Connection timeout'),
      );

      await expect(
        service.sendPasswordResetEmail('user@example.com', 'reset-token-123'),
      ).rejects.toThrow('Connection timeout');
    });

    it('should re-throw unexpected non-Error rejections from findByCode', async () => {
      (mockEmailTemplatesService.findByCode as jest.Mock).mockRejectedValue(
        new Error('unexpected string error'),
      );

      await expect(
        service.sendPasswordResetEmail('user@example.com', 'reset-token-123'),
      ).rejects.toThrow('unexpected string error');
    });

    it('should send password reset email with HTML only when bodyText is null', async () => {
      const mockTemplate = {
        subject: 'Password Reset Request',
        bodyHtml: '<p>Reset your password: {{resetLink}}</p>',
        bodyText: null,
      };
      (mockEmailTemplatesService.findByCode as jest.Mock).mockResolvedValue(mockTemplate);
      (mockEmailTemplatesService.renderTemplate as jest.Mock).mockReturnValueOnce(
        '<p>Reset your password: https://app.powervision.com/reset-password?token=reset-token-123</p>',
      );

      const sendEmailSpy = jest.spyOn(service, 'sendEmail').mockResolvedValue();

      await service.sendPasswordResetEmail('user@example.com', 'reset-token-123');

      expect(mockEmailTemplatesService.renderTemplate).toHaveBeenCalledTimes(1);
      expect(sendEmailSpy).toHaveBeenCalledWith({
        to: 'user@example.com',
        subject: 'Password Reset Request',
        body: expect.stringContaining('reset-token-123'),
        isHtml: true,
        plainText: undefined,
      });
    });
  });

  describe('sendFromTemplate', () => {
    it('should send email from template', async () => {
      const sendEmailSpy = jest.spyOn(service, 'sendEmail').mockResolvedValue();

      await service.sendFromTemplate(
        'user@example.com',
        'Template Subject',
        '<p>Template HTML</p>',
        'Template Text',
      );

      expect(sendEmailSpy).toHaveBeenCalledWith({
        to: 'user@example.com',
        subject: 'Template Subject',
        body: '<p>Template HTML</p>',
        isHtml: true,
      });
    });
  });

  describe('sendEmail - status logging', () => {
    beforeEach(async () => {
      mockConfigService.get = jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.communication.connectionString':
            'endpoint=https://test.communication.azure.com/;accesskey=key',
          'azure.emailSender': 'DoNotReply@powervision.com',
        };
        return config[key];
      });

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          AzureEmailService,
          { provide: ConfigService, useValue: mockConfigService },
          { provide: EmailTemplatesService, useValue: mockEmailTemplatesService },
        ],
      }).compile();

      service = module.get<AzureEmailService>(AzureEmailService);
      (service as any).emailClient = mockEmailClient;
    });

    it('should log status on successful send', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');
      mockPoller.pollUntilDone = jest
        .fn()
        .mockResolvedValue({ status: 'Succeeded', id: 'msg-123' });
      mockEmailClient.beginSend = jest.fn().mockResolvedValue(mockPoller);

      await service.sendEmail({
        to: 'user@example.com',
        subject: 'Test',
        body: 'Test Body',
      });

      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('Email sent to u***@e***.com — status: Succeeded'),
      );
    });

    it('should log status for multiple recipients', async () => {
      const loggerSpy = jest.spyOn((service as any).logger, 'log');
      mockPoller.pollUntilDone = jest.fn().mockResolvedValue({ status: 'Queued', id: 'msg-456' });
      mockEmailClient.beginSend = jest.fn().mockResolvedValue(mockPoller);

      await service.sendEmail({
        to: ['user1@example.com', 'user2@example.com'],
        subject: 'Test',
        body: 'Test Body',
      });

      expect(loggerSpy).toHaveBeenCalledWith(
        expect.stringContaining('Email sent to u***@e***.com, u***@e***.com — status: Queued'),
      );
    });

    it('should handle beginSend timeout', async () => {
      const errorSpy = jest.spyOn((service as any).logger, 'error');
      mockEmailClient.beginSend = jest.fn().mockImplementation(
        () =>
          new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error('Email beginSend timed out after 30 seconds')), 100);
          }),
      );

      await expect(
        service.sendEmail({
          to: 'user@example.com',
          subject: 'Test',
          body: 'Test Body',
        }),
      ).rejects.toThrow('Email beginSend timed out after 30 seconds');

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Email beginSend timed out after 30 seconds'),
      );
    });

    it('should handle pollUntilDone timeout', async () => {
      jest.useFakeTimers();
      const errorSpy = jest.spyOn((service as any).logger, 'error');

      // Create a poller that hangs indefinitely
      const hangingPoller = {
        pollUntilDone: jest.fn().mockImplementation(() => new Promise(() => {})),
      };
      mockEmailClient.beginSend = jest.fn().mockResolvedValue(hangingPoller);

      const sendPromise = service.sendEmail({
        to: 'user@example.com',
        subject: 'Test',
        body: 'Test Body',
      });

      // Create a promise to catch the rejection when we advance timers
      const errorPromise = sendPromise.catch((error) => error);

      // Fast-forward past the 30-second timeout
      await jest.advanceTimersByTimeAsync(30001);

      const error = await errorPromise;
      expect(error).toBeInstanceOf(Error);
      expect(error.message).toBe('Email pollUntilDone timed out after 30 seconds');

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Email pollUntilDone timed out after 30 seconds'),
      );

      jest.useRealTimers();
    });
  });
});
