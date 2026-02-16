import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { NotificationProcessor, NotificationJobData } from './notification.processor';
import { DeadLetterService } from '../dead-letter.service';
import { AzureNotificationHubsService } from '@/integrations/azure-notification-hubs/azure-notification-hubs.service';

describe('NotificationProcessor', () => {
  let processor: NotificationProcessor;
  let deadLetterService: jest.Mocked<DeadLetterService>;
  let notificationHubsService: jest.Mocked<AzureNotificationHubsService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationProcessor,
        {
          provide: DeadLetterService,
          useValue: { sendToDeadLetter: jest.fn() },
        },
        {
          provide: AzureNotificationHubsService,
          useValue: {
            sendToDevice: jest.fn(),
            sendToTag: jest.fn(),
          },
        },
      ],
    }).compile();

    processor = module.get<NotificationProcessor>(NotificationProcessor);
    deadLetterService = module.get(DeadLetterService);
    notificationHubsService = module.get(AzureNotificationHubsService);

    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('process - send-push', () => {
    it('should send push notification to device', async () => {
      const jobData: NotificationJobData = {
        platform: 'ios',
        token: 'device-token-123',
        title: 'Test Notification',
        body: 'This is a test',
        data: { key: 'value' },
      };

      const mockJob = {
        id: 'job-1',
        name: 'send-push',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      notificationHubsService.sendToDevice.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(notificationHubsService.sendToDevice).toHaveBeenCalledWith(
        'ios',
        'device-token-123',
        'Test Notification',
        'This is a test',
        { key: 'value' },
      );
    });

    it('should not send push if required fields are missing', async () => {
      const jobData: NotificationJobData = {
        platform: 'ios',
        // Missing token, title, body
      };

      const mockJob = {
        id: 'job-2',
        name: 'send-push',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      await processor.process(mockJob);

      expect(notificationHubsService.sendToDevice).not.toHaveBeenCalled();
    });

    it('should warn when body is missing in send-push', async () => {
      const jobData: NotificationJobData = {
        platform: 'ios',
        token: 'device-token',
        title: 'Test',
        // Missing body
        data: {},
      };

      const mockJob = {
        id: 'job-missing-body',
        name: 'send-push',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      const warnSpy = jest.spyOn(Logger.prototype, 'warn');

      await processor.process(mockJob);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Unknown platform for send-push: ios'),
      );
      expect(notificationHubsService.sendToDevice).not.toHaveBeenCalled();
    });

    it('should send push notification even for unknown platform when all fields present', async () => {
      const jobData: NotificationJobData = {
        platform: 'unknown-os',
        token: 'device-token',
        title: 'Test',
        body: 'Test body',
        data: {},
      };

      const mockJob = {
        id: 'job-unknown-platform',
        name: 'send-push',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      notificationHubsService.sendToDevice.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(notificationHubsService.sendToDevice).toHaveBeenCalledWith(
        'unknown-os',
        'device-token',
        'Test',
        'Test body',
        {},
      );
    });
  });

  describe('process - booking-confirmation', () => {
    it('should send booking confirmation notification', async () => {
      const jobData: NotificationJobData = {
        employeeId: 'emp-123',
        sessionId: 'session-456',
        scheduledAt: '2026-02-15T10:00:00Z',
      };

      const mockJob = {
        id: 'job-3',
        name: 'booking-confirmation',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      notificationHubsService.sendToTag.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(notificationHubsService.sendToTag).toHaveBeenCalledWith(
        'employee:emp-123',
        'Booking Confirmed',
        'Your session has been booked for 2026-02-15T10:00:00Z',
        { sessionId: 'session-456', type: 'booking_confirmation' },
      );
    });

    it('should not send notification if employeeId is missing', async () => {
      const jobData: NotificationJobData = {
        sessionId: 'session-456',
        scheduledAt: '2026-02-15T10:00:00Z',
      };

      const mockJob = {
        id: 'job-4',
        name: 'booking-confirmation',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      await processor.process(mockJob);

      expect(notificationHubsService.sendToTag).not.toHaveBeenCalled();
    });

    it('should use empty string for missing sessionId in confirmation', async () => {
      const jobData: NotificationJobData = {
        employeeId: 'emp-100',
        scheduledAt: '2026-02-15T10:00:00Z',
      };

      const mockJob = {
        id: 'job-4b',
        name: 'booking-confirmation',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      notificationHubsService.sendToTag.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(notificationHubsService.sendToTag).toHaveBeenCalledWith(
        'employee:emp-100',
        'Booking Confirmed',
        expect.any(String),
        { sessionId: '', type: 'booking_confirmation' },
      );
    });
  });

  describe('process - booking-rescheduled', () => {
    it('should send booking rescheduled notification', async () => {
      const jobData: NotificationJobData = {
        employeeId: 'emp-789',
        sessionId: 'session-101',
        scheduledAt: '2026-02-20T14:00:00Z',
      };

      const mockJob = {
        id: 'job-5',
        name: 'booking-rescheduled',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      notificationHubsService.sendToTag.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(notificationHubsService.sendToTag).toHaveBeenCalledWith(
        'employee:emp-789',
        'Session Rescheduled',
        'Your session has been rescheduled to 2026-02-20T14:00:00Z',
        { sessionId: 'session-101', type: 'booking_rescheduled' },
      );
    });

    it('should not send notification if employeeId is missing', async () => {
      const jobData: NotificationJobData = {
        sessionId: 'session-101',
        scheduledAt: '2026-02-20T14:00:00Z',
      };

      const mockJob = {
        id: 'job-6',
        name: 'booking-rescheduled',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      await processor.process(mockJob);

      expect(notificationHubsService.sendToTag).not.toHaveBeenCalled();
    });

    it('should use empty string for missing sessionId in reschedule', async () => {
      const jobData: NotificationJobData = {
        employeeId: 'emp-200',
        scheduledAt: '2026-02-20T14:00:00Z',
      };

      const mockJob = {
        id: 'job-6b',
        name: 'booking-rescheduled',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      notificationHubsService.sendToTag.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(notificationHubsService.sendToTag).toHaveBeenCalledWith(
        'employee:emp-200',
        'Session Rescheduled',
        expect.any(String),
        { sessionId: '', type: 'booking_rescheduled' },
      );
    });
  });

  describe('process - booking-cancelled', () => {
    it('should send booking cancelled notification', async () => {
      const jobData: NotificationJobData = {
        employeeId: 'emp-999',
        sessionId: 'session-202',
      };

      const mockJob = {
        id: 'job-7',
        name: 'booking-cancelled',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      notificationHubsService.sendToTag.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(notificationHubsService.sendToTag).toHaveBeenCalledWith(
        'employee:emp-999',
        'Session Cancelled',
        'Your session has been cancelled.',
        { sessionId: 'session-202', type: 'booking_cancelled' },
      );
    });

    it('should not send notification if employeeId is missing', async () => {
      const jobData: NotificationJobData = {
        sessionId: 'session-202',
      };

      const mockJob = {
        id: 'job-8',
        name: 'booking-cancelled',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      await processor.process(mockJob);

      expect(notificationHubsService.sendToTag).not.toHaveBeenCalled();
    });

    it('should use empty string for missing sessionId in cancellation', async () => {
      const jobData: NotificationJobData = {
        employeeId: 'emp-300',
      };

      const mockJob = {
        id: 'job-8b',
        name: 'booking-cancelled',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      notificationHubsService.sendToTag.mockResolvedValue(undefined);

      await processor.process(mockJob);

      expect(notificationHubsService.sendToTag).toHaveBeenCalledWith(
        'employee:emp-300',
        'Session Cancelled',
        'Your session has been cancelled.',
        { sessionId: '', type: 'booking_cancelled' },
      );
    });
  });

  describe('process - unknown job type', () => {
    it('should log warning for unknown job type', async () => {
      const jobData: NotificationJobData = {};

      const mockJob = {
        id: 'job-9',
        name: 'unknown-job-type',
        data: jobData,
      } as unknown as Job<NotificationJobData>;

      const logSpy = jest.spyOn(Logger.prototype, 'warn');

      await processor.process(mockJob);

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Unknown notification job type: unknown-job-type'),
        expect.objectContaining({ hasToken: false }),
      );
      expect(notificationHubsService.sendToDevice).not.toHaveBeenCalled();
      expect(notificationHubsService.sendToTag).not.toHaveBeenCalled();
    });
  });

  describe('onFailed', () => {
    it('should send to dead-letter queue after all retries exhausted', async () => {
      const jobData: NotificationJobData = {
        employeeId: 'emp-123',
        sessionId: 'session-456',
      };

      const mockJob = {
        id: 'job-10',
        name: 'booking-confirmation',
        data: jobData,
        attemptsMade: 3,
        opts: { attempts: 3 },
      } as unknown as Job<NotificationJobData>;

      const error = new Error('Notification service unavailable');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'notification',
        'job-10',
        jobData,
        'Notification service unavailable',
      );
    });

    it('should not send to dead-letter queue if retries not exhausted', async () => {
      const jobData: NotificationJobData = {
        employeeId: 'emp-123',
        sessionId: 'session-456',
      };

      const mockJob = {
        id: 'job-11',
        name: 'booking-confirmation',
        data: jobData,
        attemptsMade: 1,
        opts: { attempts: 3 },
      } as unknown as Job<NotificationJobData>;

      const error = new Error('Temporary failure');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).not.toHaveBeenCalled();
    });

    it('should use default attempts value when not specified', async () => {
      const jobData: NotificationJobData = {
        employeeId: 'emp-123',
      };

      const mockJob = {
        id: 'job-12',
        data: jobData,
        attemptsMade: 3,
        opts: {},
      } as unknown as Job<NotificationJobData>;

      const error = new Error('Failed');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'notification',
        'job-12',
        jobData,
        'Failed',
      );
    });

    it('should handle undefined job.id in onFailed', async () => {
      const jobData: NotificationJobData = {
        employeeId: 'emp-123',
      };

      const mockJob = {
        id: undefined,
        data: jobData,
        attemptsMade: 3,
        opts: { attempts: 3 },
      } as unknown as Job<NotificationJobData>;

      const error = new Error('Failed');

      await processor.onFailed(mockJob, error);

      expect(deadLetterService.sendToDeadLetter).toHaveBeenCalledWith(
        'notification',
        '',
        jobData,
        'Failed',
      );
    });
  });
});
