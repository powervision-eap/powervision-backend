import { Test, TestingModule } from '@nestjs/testing';
import { Logger, NotFoundException } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { EmailProcessor, EmailJobData } from './email.processor';
import { DeadLetterService } from '../dead-letter.service';
import { AzureEmailService } from '@/integrations/azure-email/azure-email.service';
import { EmailTemplatesService } from '@/modules/email-templates/email-templates.service';

describe('EmailProcessor', () => {
  let processor: EmailProcessor;
  let deadLetterService: jest.Mocked<DeadLetterService>;
  let azureEmailService: jest.Mocked<AzureEmailService>;
  let emailTemplatesService: jest.Mocked<Partial<EmailTemplatesService>>;

  beforeEach(async () => {
    const mockDeadLetterService = {
      sendToDeadLetter: jest.fn(),
    };

    const mockAzureEmailService = {
      sendEmail: jest.fn(),
    };

    emailTemplatesService = {
      findByCode: jest.fn(),
      renderFullTemplate: jest.fn(),
      renderTemplate: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailProcessor,
        {
          provide: DeadLetterService,
          useValue: mockDeadLetterService,
        },
        {
          provide: AzureEmailService,
          useValue: mockAzureEmailService,
        },
        {
          provide: EmailTemplatesService,
          useValue: emailTemplatesService,
        },
        {
          provide: getQueueToken('email'),
          useValue: { getJobs: jest.fn().mockResolvedValue([]) },
        },
      ],
    }).compile();

    processor = module.get<EmailProcessor>(EmailProcessor);
    deadLetterService = module.get(DeadLetterService);
    azureEmailService = module.get(AzureEmailService);

    // Suppress logs during tests
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('process', () => {
    it('should successfully send an email', async () => {
      const jobData: EmailJobData = {
        to: 'test@example.com',
        subject: 'Test Email',
        htmlContent: '<p>Hello World</p>',
        textContent: 'Hello World',
      };

      const mockJob = {
        id: 'job-1',
        name: 'send-email',
        data: jobData,
        progress: jest.fn(),
        log: jest.fn(),
      } as unknown as Job<EmailJobData>;

      azureEmailService.sendEmail.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(azureEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'test@example.com',
        subject: 'Test Email',
        body: '<p>Hello World</p>',
        isHtml: true,
      });
      expect(azureEmailService.sendEmail).toHaveBeenCalledTimes(1);
    });

    it('should resolve templateCode and use rendered HTML and template subject', async () => {
      const mockTemplate = { subject: 'Welcome from Template', bodyHtml: '<p>Hi!</p>' } as any;
      const renderedHtml = '<p>Hi John!</p>';

      (emailTemplatesService.findByCode as jest.Mock).mockResolvedValue(mockTemplate);
      (emailTemplatesService.renderFullTemplate as jest.Mock).mockResolvedValue(renderedHtml);

      const jobData: EmailJobData = {
        to: 'user@example.com',
        subject: 'Fallback Subject',
        htmlContent: '<p>Fallback HTML</p>',
        templateCode: 'WELCOME',
        templateVariables: { firstName: 'John', tempPassword: 'abc', loginUrl: 'https://app' },
      };

      const mockJob = {
        id: 'job-2',
        data: jobData,
      } as unknown as Job<EmailJobData>;

      azureEmailService.sendEmail.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(emailTemplatesService.findByCode).toHaveBeenCalledWith('WELCOME');
      expect(emailTemplatesService.renderFullTemplate).toHaveBeenCalledWith(mockTemplate, {
        firstName: 'John',
        tempPassword: 'abc',
        loginUrl: 'https://app',
      });
      expect(azureEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'user@example.com',
        subject: 'Welcome from Template',
        body: renderedHtml,
        isHtml: true,
      });
    });

    it('should pass plainText when template has bodyText', async () => {
      const mockTemplate = {
        subject: 'Your Login Verification Code',
        bodyHtml: '<p>Code: <strong>{{otpCode}}</strong></p>',
        bodyText: 'Your login code is: {{otpCode}}. Expires in 5 minutes.',
      } as any;
      const renderedHtml = '<p>Code: <strong>123456</strong></p>';
      const renderedText = 'Your login code is: 123456. Expires in 5 minutes.';

      (emailTemplatesService.findByCode as jest.Mock).mockResolvedValue(mockTemplate);
      (emailTemplatesService.renderFullTemplate as jest.Mock).mockResolvedValue(renderedHtml);
      (emailTemplatesService.renderTemplate as jest.Mock).mockReturnValue(renderedText);

      const jobData: EmailJobData = {
        to: 'user@example.com',
        subject: 'Fallback Subject',
        htmlContent: '<p>Fallback</p>',
        templateCode: 'OTP_LOGIN',
        templateVariables: { otpCode: '123456' },
      };

      const mockJob = {
        id: 'job-plaintext',
        data: jobData,
      } as unknown as Job<EmailJobData>;

      azureEmailService.sendEmail.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(azureEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'user@example.com',
        subject: 'Your Login Verification Code',
        body: renderedHtml,
        isHtml: true,
        plainText: renderedText,
      });
    });

    it('should fall back to htmlContent when template not found (NotFoundException)', async () => {
      (emailTemplatesService.findByCode as jest.Mock).mockRejectedValue(
        new NotFoundException('Template not found'),
      );

      const jobData: EmailJobData = {
        to: 'user@example.com',
        subject: 'Fallback Subject',
        htmlContent: '<p>Fallback HTML</p>',
        templateCode: 'MISSING_CODE',
        templateVariables: {},
      };

      const mockJob = {
        id: 'job-fallback',
        data: jobData,
      } as unknown as Job<EmailJobData>;

      azureEmailService.sendEmail.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(azureEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'user@example.com',
        subject: 'Fallback Subject',
        body: '<p>Fallback HTML</p>',
        isHtml: true,
      });
    });

    it('should rethrow non-NotFoundException errors from template resolution', async () => {
      (emailTemplatesService.findByCode as jest.Mock).mockRejectedValue(
        new Error('DB connection failed'),
      );

      const jobData: EmailJobData = {
        to: 'user@example.com',
        subject: 'Subject',
        htmlContent: '<p>HTML</p>',
        templateCode: 'WELCOME',
        templateVariables: {},
      };

      const mockJob = {
        id: 'job-db-error',
        data: jobData,
      } as unknown as Job<EmailJobData>;

      await expect(processor.process(mockJob)).rejects.toThrow('DB connection failed');
    });

    it('should use htmlContent directly when no templateCode is provided', async () => {
      const jobData: EmailJobData = {
        to: 'user@example.com',
        subject: 'Direct Subject',
        htmlContent: '<p>Direct HTML</p>',
      };

      const mockJob = {
        id: 'job-no-template',
        data: jobData,
      } as unknown as Job<EmailJobData>;

      azureEmailService.sendEmail.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(emailTemplatesService.findByCode).not.toHaveBeenCalled();
      expect(azureEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'user@example.com',
        subject: 'Direct Subject',
        body: '<p>Direct HTML</p>',
        isHtml: true,
      });
    });

    it('should throw error if email service fails', async () => {
      const jobData: EmailJobData = {
        to: 'fail@example.com',
        subject: 'Test',
        htmlContent: '<p>Test</p>',
      };

      const mockJob = {
        id: 'job-3',
        data: jobData,
      } as unknown as Job<EmailJobData>;

      const error = new Error('SMTP connection failed');
      azureEmailService.sendEmail.mockRejectedValue(error);

      await expect(processor.process(mockJob)).rejects.toThrow('SMTP connection failed');
      expect(azureEmailService.sendEmail).toHaveBeenCalledTimes(1);
    });
  });

  describe('process - validation edge cases', () => {
    it('should throw error when to field is null', async () => {
      const jobData: EmailJobData = {
        to: null as any,
        subject: 'Test',
        htmlContent: '<p>Test</p>',
      };

      const mockJob = {
        id: 'job-null-to',
        data: jobData,
      } as unknown as Job<EmailJobData>;

      await expect(processor.process(mockJob)).rejects.toThrow(
        'Missing required fields: to or subject',
      );
    });

    it('should throw error when subject field is null', async () => {
      const jobData: EmailJobData = {
        to: 'test@example.com',
        subject: null as any,
        htmlContent: '<p>Test</p>',
      };

      const mockJob = {
        id: 'job-null-subject',
        data: jobData,
      } as unknown as Job<EmailJobData>;

      await expect(processor.process(mockJob)).rejects.toThrow(
        'Missing required fields: to or subject',
      );
    });

    it('should handle PII masking when email is null', async () => {
      const jobData: EmailJobData = {
        to: null as any,
        subject: null as any,
        htmlContent: '<p>Test</p>',
      };

      const mockJob = {
        id: 'job-mask-null',
        data: jobData,
      } as unknown as Job<EmailJobData>;

      await expect(processor.process(mockJob)).rejects.toThrow();
    });
  });

  describe('onFailed', () => {
    it('should send to dead-letter queue after all retries exhausted', async () => {
      const jobData: EmailJobData = {
        to: 'test@example.com',
        subject: 'Failed Email',
        htmlContent: '<p>Test</p>',
      };

      const mockJob = {
        id: 'job-4',
        data: jobData,
        attemptsMade: 3,
        opts: { attempts: 3 },
      } as unknown as Job<EmailJobData>;

      const error = new Error('Max retries reached');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'email',
        'job-4',
        jobData,
        'Max retries reached',
      );
      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledTimes(1);
    });

    it('should not send to dead-letter queue if retries not exhausted', async () => {
      const jobData: EmailJobData = {
        to: 'test@example.com',
        subject: 'Failed Email',
        htmlContent: '<p>Test</p>',
      };

      const mockJob = {
        id: 'job-5',
        data: jobData,
        attemptsMade: 1,
        opts: { attempts: 3 },
      } as unknown as Job<EmailJobData>;

      const error = new Error('Temporary failure');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).not.toHaveBeenCalled();
    });

    it('should handle undefined job id', async () => {
      const jobData: EmailJobData = {
        to: 'test@example.com',
        subject: 'Failed Email',
        htmlContent: '<p>Test</p>',
      };

      const mockJob = {
        id: undefined,
        data: jobData,
        attemptsMade: 3,
        opts: { attempts: 3 },
      } as unknown as Job<EmailJobData>;

      const error = new Error('Failed');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'email',
        '',
        jobData,
        'Failed',
      );
    });

    it('should handle default attempts value when not specified', async () => {
      const jobData: EmailJobData = {
        to: 'test@example.com',
        subject: 'Failed Email',
        htmlContent: '<p>Test</p>',
      };

      const mockJob = {
        id: 'job-6',
        data: jobData,
        attemptsMade: 3,
        opts: {},
      } as unknown as Job<EmailJobData>;

      const error = new Error('Failed');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'email',
        'job-6',
        jobData,
        'Failed',
      );
    });
  });
});
