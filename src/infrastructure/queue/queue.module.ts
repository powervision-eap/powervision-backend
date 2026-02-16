import { Module, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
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

const ENTITIES = [
  UserSession, Otp, PasswordResetToken, AuditLog, User, Session,
  PushNotificationToken, Case, Account, Employee, HotlineLog, ImportJob,
];

const BULL_QUEUES = [
  { name: 'email', defaultJobOptions: { attempts: 3, backoff: { type: 'exponential' as const, delay: 2000 }, removeOnComplete: 100, removeOnFail: 500 } },
  { name: 'notification', defaultJobOptions: { attempts: 3, backoff: { type: 'exponential' as const, delay: 1000 }, removeOnComplete: 100, removeOnFail: 500 } },
  { name: 'import', defaultJobOptions: { attempts: 1, removeOnComplete: 50, removeOnFail: 100 } },
  { name: 'report', defaultJobOptions: { attempts: 2, backoff: { type: 'exponential' as const, delay: 5000 }, removeOnComplete: 50, removeOnFail: 100 } },
  { name: 'scheduled', defaultJobOptions: { attempts: 2, backoff: { type: 'fixed' as const, delay: 10000 }, removeOnComplete: 10, removeOnFail: 50 } },
];

/**
 * Queue module - BullMQ job queues backed by Redis
 * Single Responsibility: Manages all background job queues and scheduled tasks
 *
 * When Redis is disabled (no REDIS_HOST), processors are not registered
 * and queues use null stubs provided by RedisModule.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature(ENTITIES),
    // Only register BullMQ queues when Redis is available
    ...(REDIS_ENABLED ? [BullModule.registerQueue(...BULL_QUEUES)] : []),
    AzureBlobModule,
    AzureEmailModule,
    AzureNotificationHubsModule,
  ],
  // Only register processors when Redis is available (they create Workers that need Redis)
  providers: [
    ...(REDIS_ENABLED
      ? [EmailProcessor, NotificationProcessor, ImportProcessor, ReportProcessor, ScheduledProcessor]
      : []),
    DeadLetterService,
    CsvReportGenerator,
    ExcelReportGenerator,
    PdfReportGenerator,
  ],
  exports: [...(REDIS_ENABLED ? [BullModule] : []), DeadLetterService],
})
export class QueueModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueModule.name);

  constructor(@InjectQueue('scheduled') private readonly scheduledQueue: Queue) {}

  async onModuleInit() {
    if (!REDIS_ENABLED) {
      this.logger.warn('Redis disabled — skipping repeatable job registration');
      return;
    }
    try {
      await this.registerRepeatableJobs();
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.logger.error(`Failed to register repeatable jobs: ${err.message}`, err.stack);
    }
  }

  onModuleDestroy() {
    if (REDIS_ENABLED) {
      this.logger.log('Queue module shutting down, waiting for active jobs to complete...');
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
