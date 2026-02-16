import { Module, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { EmailProcessor } from './processors/email.processor';
import { NotificationProcessor } from './processors/notification.processor';
import { ImportProcessor } from './processors/import.processor';
import { ReportProcessor } from './processors/report.processor';
import { ScheduledProcessor } from './processors/scheduled.processor';
import { DeadLetterService } from './dead-letter.service';
import { CsvReportGenerator } from '@/modules/reports/generators/csv-report.generator';
import { ExcelReportGenerator } from '@/modules/reports/generators/excel-report.generator';
import { PdfReportGenerator } from '@/modules/reports/generators/pdf-report.generator';
import { AzureBlobModule } from '@/integrations/azure-blob/azure-blob.module';
import { AzureEmailModule } from '@/integrations/azure-email/azure-email.module';
import { AzureNotificationHubsModule } from '@/integrations/azure-notification-hubs/azure-notification-hubs.module';
import {
  UserSession,
  Otp,
  PasswordResetToken,
  AuditLog,
  User,
  Session,
  PushNotificationToken,
  Case,
  Account,
  Employee,
  HotlineLog,
  ImportJob,
} from '@/database/entities';

/**
 * Queue module - BullMQ job queues backed by Azure Redis
 * Single Responsibility: Manages all background job queues and scheduled tasks
 *
 * Queues:
 * - email: Send emails via Azure Communication Services
 * - notification: Push notifications via Azure Notification Hubs
 * - import: Bulk CSV/XLSX employee imports
 * - report: PDF/Excel report generation
 * - scheduled: Repeatable tasks (session timeout, token cleanup, etc.)
 */
@Module({
  imports: [
    // Entities needed by processors
    TypeOrmModule.forFeature([
      // ScheduledProcessor entities
      UserSession,
      Otp,
      PasswordResetToken,
      AuditLog,
      User,
      Session,
      PushNotificationToken,
      // ReportProcessor entities
      Case,
      Account,
      Employee,
      HotlineLog,
      // ImportProcessor entities
      ImportJob,
    ]),
    BullModule.registerQueue(
      {
        name: 'email',
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      },
      {
        name: 'notification',
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      },
      {
        name: 'import',
        defaultJobOptions: {
          attempts: 1,
          removeOnComplete: 50,
          removeOnFail: 100,
        },
      },
      {
        name: 'report',
        defaultJobOptions: {
          attempts: 2,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: 50,
          removeOnFail: 100,
        },
      },
      {
        name: 'scheduled',
        defaultJobOptions: {
          attempts: 2,
          backoff: { type: 'fixed', delay: 10000 },
          removeOnComplete: 10,
          removeOnFail: 50,
        },
      },
    ),
    // Azure service modules needed by processors
    AzureBlobModule,
    AzureEmailModule,
    AzureNotificationHubsModule,
  ],
  providers: [
    EmailProcessor,
    NotificationProcessor,
    ImportProcessor,
    ReportProcessor,
    ScheduledProcessor,
    DeadLetterService,
    // Report generators used by ReportProcessor
    CsvReportGenerator,
    ExcelReportGenerator,
    PdfReportGenerator,
  ],
  exports: [BullModule, DeadLetterService],
})
export class QueueModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueModule.name);

  constructor(@InjectQueue('scheduled') private readonly scheduledQueue: Queue) {}

  /**
   * Register repeatable jobs on startup.
   * BullMQ ensures only ONE worker processes each repeatable job across all AKS pods.
   */
  async onModuleInit() {
    try {
      await this.registerRepeatableJobs();
    } catch (error) {
      // Log error but don't crash the app - repeatable jobs can be registered on next pod restart
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Failed to register repeatable jobs: ${err.message}`, err.stack);
    }
  }

  /**
   * Graceful shutdown for AKS rolling deployments.
   * BullMQ workers are managed by @nestjs/bullmq and closed automatically
   * when the module is destroyed. This gives visibility during pod termination.
   */
  onModuleDestroy() {
    this.logger.log('Queue module shutting down, waiting for active jobs to complete...');
  }

  private async registerRepeatableJobs() {
    const repeatableJobs = [
      {
        name: 'session-timeout-check',
        pattern: '*/5 * * * *', // Every 5 minutes
      },
      {
        name: 'token-cleanup',
        pattern: '0 3 * * *', // Daily at 03:00 UTC
      },
      {
        name: 'audit-retention',
        pattern: '0 2 * * *', // Daily at 02:00 UTC
      },
      {
        name: 'account-anonymization',
        pattern: '0 4 * * *', // Daily at 04:00 UTC
      },
      {
        name: 'appointment-reminder-24h',
        pattern: '0 * * * *', // Every hour
      },
      {
        name: 'appointment-reminder-1h',
        pattern: '*/15 * * * *', // Every 15 minutes
      },
    ];

    // Get current job names from config
    const currentJobNames = new Set(repeatableJobs.map((j) => j.name));

    // Get existing repeatable jobs from Redis
    const existingJobs = await this.scheduledQueue.getRepeatableJobs();

    // Remove orphaned jobs (no longer in current config)
    for (const existing of existingJobs) {
      if (!currentJobNames.has(existing.name ?? '')) {
        await this.scheduledQueue.removeRepeatableByKey(existing.key);
        this.logger.warn(`Removed orphaned repeatable job: ${existing.name}`);
      }
    }

    // Register current jobs
    for (const job of repeatableJobs) {
      await this.scheduledQueue.upsertJobScheduler(
        job.name,
        { pattern: job.pattern },
        { data: { type: job.name } },
      );
      this.logger.log(`Registered repeatable job: ${job.name} (${job.pattern})`);
    }
  }
}
