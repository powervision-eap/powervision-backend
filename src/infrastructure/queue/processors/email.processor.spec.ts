import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { EmailProcessor, EmailJobData } from './email.processor';
import { DeadLetterService } from '../dead-letter.service';
import { AzureEmailService } from '@/integrations/azure-email/azure-email.service';

describe('EmailProcessor', () => {
  let processor: EmailProcessor;
  let deadLetterService: jest.Mocked<DeadLetterService>;
  let azureEmailService: jest.Mocked<AzureEmailService>;

  beforeEach(async () => {
    const mockDeadLetterService = {
      sendToDeadLetter: jest.fn(),
    };

    const mockAzureEmailService = {
      sendEmail: jest.fn(),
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
      ],
    }).compile();

    processor = module.get<EmailProcessor>(EmailProcessor);
    deadLetterService = module.get(DeadLetterService);
    azureEmailService = module.get(AzureEmailService);

    // Suppress logs during tests
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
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

    it('should send email with template variables', async () => {
      const jobData: EmailJobData = {
        to: 'user@example.com',
        subject: 'Welcome',
        htmlContent: '<p>Welcome {{name}}!</p>',
        templateCode: 'welcome',
        templateVariables: { name: 'John Doe' },
      };

      const mockJob = {
        id: 'job-2',
        data: jobData,
      } as unknown as Job<EmailJobData>;

      azureEmailService.sendEmail.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(azureEmailService.sendEmail).toHaveBeenCalledWith({
        to: 'user@example.com',
        subject: 'Welcome',
        body: '<p>Welcome {{name}}!</p>',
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
