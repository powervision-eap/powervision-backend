import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { DeadLetterService } from '../dead-letter.service';
import { AzureNotificationHubsService } from '@/integrations/azure-notification-hubs/azure-notification-hubs.service';

export interface NotificationJobData {
  platform?: string;
  token?: string;
  title?: string;
  body?: string;
  data?: Record<string, string>;
  // Booking-related jobs
  employeeId?: string;
  sessionId?: string;
  providerId?: string;
  scheduledAt?: string;
}

/**
 * Notification processor - Push notifications via Azure Notification Hubs
 * Concurrency: 10 per pod
 */
@Processor('notification', { concurrency: 10 })
export class NotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationProcessor.name);

  constructor(
    private readonly deadLetterService: DeadLetterService,
    private readonly notificationHubsService: AzureNotificationHubsService,
  ) {
    super();
  }

  async process(job: Job<NotificationJobData>): Promise<void> {
    this.logger.log(`Processing notification job ${job.id} (${job.name})`);

    switch (job.name) {
      case 'send-push':
        if (!job.data.platform || !job.data.token || !job.data.title) {
          /* istanbul ignore next - defensive check, job.data.token presence is guaranteed by condition */
          this.logger.error(
            `Missing required fields for send-push: platform=${job.data.platform}, token=${job.data.token ? 'present' : 'missing'}, title=${job.data.title}`,
          );
          return; // Skip job, don't throw (avoid retry loop)
        }

        if (job.data.platform && job.data.token && job.data.title && job.data.body) {
          await this.notificationHubsService.sendToDevice(
            job.data.platform,
            job.data.token,
            job.data.title,
            job.data.body,
            job.data.data,
          );
        } else {
          this.logger.warn(`Unknown platform for send-push: ${job.data.platform}`);
        }
        break;

      case 'booking-confirmation':
        this.logger.log(
          `Booking confirmation: employee=${job.data.employeeId} session=${job.data.sessionId}`,
        );
        // Send push via tag (employee ID)
        if (job.data.employeeId) {
          await this.notificationHubsService.sendToTag(
            `employee:${job.data.employeeId}`,
            'Booking Confirmed',
            `Your session has been booked for ${job.data.scheduledAt}`,
            { sessionId: job.data.sessionId || '', type: 'booking_confirmation' },
          );
        }
        break;

      case 'booking-rescheduled':
        this.logger.log(
          `Booking rescheduled: employee=${job.data.employeeId} session=${job.data.sessionId}`,
        );
        if (job.data.employeeId) {
          await this.notificationHubsService.sendToTag(
            `employee:${job.data.employeeId}`,
            'Session Rescheduled',
            `Your session has been rescheduled to ${job.data.scheduledAt}`,
            { sessionId: job.data.sessionId || '', type: 'booking_rescheduled' },
          );
        }
        break;

      case 'booking-cancelled':
        this.logger.log(
          `Booking cancelled: employee=${job.data.employeeId} session=${job.data.sessionId}`,
        );
        if (job.data.employeeId) {
          await this.notificationHubsService.sendToTag(
            `employee:${job.data.employeeId}`,
            'Session Cancelled',
            'Your session has been cancelled.',
            { sessionId: job.data.sessionId || '', type: 'booking_cancelled' },
          );
        }
        break;

      case 'survey-invitation':
        // S3 stub — Send satisfaction survey push notification after session completion.
        // TODO: S3 — Implement survey URL generation and link to survey template in email-templates.
        this.logger.log(
          `Survey invitation stub: employee=${job.data.employeeId} session=${job.data.sessionId}`,
        );
        if (job.data.employeeId) {
          await this.notificationHubsService.sendToTag(
            `employee:${job.data.employeeId}`,
            'How was your session?',
            'Please take a moment to share your feedback.',
            { sessionId: job.data.sessionId || '', type: 'survey_invitation' },
          );
        }
        break;

      default:
        this.logger.warn(`Unknown notification job type: ${job.name}`, {
          platform: job.data.platform,
          hasToken: !!job.data.token,
        });
    }

    this.logger.log(`Notification job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<NotificationJobData>, error: Error) {
    this.logger.error(
      `Notification job ${job.id} failed (attempt ${job.attemptsMade}/${job.opts.attempts}): ${error.message}`,
    );

    if (job.attemptsMade >= (job.opts.attempts ?? 3)) {
      await this.deadLetterService.sendToDeadLetter(
        'notification',
        job.id ?? '',
        job.data,
        error.message,
      );
    }
  }
}
