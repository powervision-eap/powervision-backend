import { Module, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { REDIS_ENABLED } from '../redis/redis.module';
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
import { AuditModule } from '@/modules/audit/audit.module';
import { EmailTemplatesModule } from '@/modules/email-templates/email-templates.module';
import { UsersModule } from '@/modules/users/users.module';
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
  Contract,
  AccountPoc,
  Provider,
  Role,
} from '@/database/entities';

const ENTITIES = [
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
  Contract,
  AccountPoc,
  Provider,
  Role,
];

/**
 * Queue module - BullMQ job processors
 * Single Responsibility: Registers queue processors and scheduled tasks
 *
 * Queue tokens (BullQueue_*) are provided globally by RedisModule.
 * When Redis is disabled, processors are not registered (no Workers needed).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature(ENTITIES),
    AzureBlobModule,
    AzureEmailModule,
    EmailTemplatesModule,
    AzureNotificationHubsModule,
    AuditModule,
    UsersModule,
  ],
  // Only register processors when Redis is available (they create Workers that need Redis)
  providers: [
    ...(REDIS_ENABLED
      ? [
          EmailProcessor,
          NotificationProcessor,
          ImportProcessor,
          ReportProcessor,
          ScheduledProcessor,
        ]
      : []),
    DeadLetterService,
    CsvReportGenerator,
    ExcelReportGenerator,
    PdfReportGenerator,
  ],
  exports: [DeadLetterService],
})
export class QueueModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueModule.name);

  constructor(@InjectQueue('scheduled') private readonly scheduledQueue: Queue) {}

  async onModuleInit() {
    if (!REDIS_ENABLED) {
      this.logger.warn('Redis disabled — skipping repeatable job registration');
      return;
    }
    // Try/catch #1 — Resume paused queue. Failure is logged but does NOT prevent job registration.
    // Queue.pause() is Redis-global; the replacement pod must unpause so Workers
    // (BLMOVE/BRPOPLPUSH) can see jobs that landed in `paused` instead of `wait`.
    try {
      if (await this.scheduledQueue.isPaused()) {
        await this.scheduledQueue.resume();
        this.logger.log('Scheduled queue resumed after previous pod shutdown');
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Failed to resume scheduled queue: ${err.message}`, err.stack);
      // NOTE: Queue may remain paused. Workers will not process jobs until manually resumed.
      // This should trigger an alert via Application Insights error tracking.
    }

    // Try/catch #2 — Register repeatable jobs. Independent from resume() so jobs are
    // always registered even if resume() failed (avoids losing job schedules on pod restart).
    try {
      await this.registerRepeatableJobs();
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Failed to register repeatable jobs: ${err.message}`, err.stack);
    }
  }

  async onModuleDestroy() {
    if (!REDIS_ENABLED) return;

    this.logger.log('Queue module shutting down — pausing scheduled queue...');
    try {
      // Pause the queue so no new jobs are dispatched to this pod during shutdown.
      // Active jobs continue to completion; WorkerHost.close() handles Worker teardown.
      await this.scheduledQueue.pause();
      this.logger.log('Scheduled queue paused successfully');
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Failed to pause queue during shutdown: ${err.message}`, err.stack);
    }
  }

  private async registerRepeatableJobs() {
    const repeatableJobs = [
      { name: 'session-timeout-check', pattern: '*/5 * * * *' },
      { name: 'token-cleanup', pattern: '0 3 * * *' },
      { name: 'audit-retention', pattern: '0 2 * * *' },
      { name: 'account-anonymization', pattern: '0 4 * * *' },
      { name: 'appointment-reminder-24h', pattern: '0 * * * *' },
      { name: 'appointment-reminder-1h', pattern: '*/15 * * * *' },
      { name: 'contract-expiry-check', pattern: '0 1 * * 1' }, // Weekly Monday 9am PH time (UTC+8 → 01:00 UTC)
      { name: 'license-expiry-check', pattern: '0 2 * * *' }, // Daily 2am UTC — provider license expiry alerts
    ];

    const currentJobNames = new Set(repeatableJobs.map((j) => j.name));
    const existingJobs = await this.scheduledQueue.getRepeatableJobs();

    for (const existing of existingJobs) {
      if (!currentJobNames.has(existing.name ?? '')) {
        await this.scheduledQueue.removeRepeatableByKey(existing.key);
        this.logger.warn(`Removed orphaned repeatable job: ${existing.name}`);
      }
    }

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
