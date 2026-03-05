import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Repository, LessThan, Between, MoreThan, IsNull } from 'typeorm';
import { Job, Queue } from 'bullmq';
import { Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import {
  UserSession,
  Otp,
  PasswordResetToken,
  AuditLog,
  User,
  Session,
  PushNotificationToken,
} from '@/database/entities';

interface ScheduledJobData {
  type: string;
}

/** Nil UUID used as actorId for system-initiated audit log entries (e.g. session timeout, scheduled cleanup) */
const SYSTEM_ACTOR_ID = '00000000-0000-0000-0000-000000000000';

/**
 * Scheduled processor - Handles all repeatable/cron jobs
 * Single Responsibility: Routes scheduled jobs to appropriate handlers
 *
 * All scheduled tasks use BullMQ repeatable jobs (not @nestjs/schedule)
 * to ensure only ONE worker processes each job across all AKS pods.
 */
@Processor('scheduled', { concurrency: 2 })
export class ScheduledProcessor extends WorkerHost {
  private readonly logger = new Logger(ScheduledProcessor.name);

  constructor(
    @InjectRepository(UserSession)
    private readonly sessionRepo: Repository<UserSession>,
    @InjectRepository(Otp)
    private readonly otpRepo: Repository<Otp>,
    @InjectRepository(PasswordResetToken)
    private readonly resetTokenRepo: Repository<PasswordResetToken>,
    @InjectRepository(AuditLog)
    private readonly auditLogRepo: Repository<AuditLog>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Session)
    private readonly appointmentRepo: Repository<Session>,
    @InjectRepository(PushNotificationToken)
    private readonly pushTokenRepo: Repository<PushNotificationToken>,
    @InjectQueue('email')
    private readonly emailQueue: Queue,
    @InjectQueue('notification')
    private readonly notificationQueue: Queue,
    @Inject(CACHE_MANAGER)
    private readonly cacheManager: Cache,
  ) {
    super();
  }

  async process(job: Job<ScheduledJobData>): Promise<void> {
    const { type } = job.data;
    this.logger.log(`Processing scheduled job: ${type}`);

    try {
      switch (type) {
        case 'session-timeout-check':
          await this.handleSessionTimeoutCheck();
          break;
        case 'token-cleanup':
          await this.handleTokenCleanup();
          break;
        case 'audit-retention':
          await this.handleAuditRetention();
          break;
        case 'account-anonymization':
          await this.handleAccountAnonymization();
          break;
        case 'appointment-reminder-24h':
          await this.handleAppointmentReminder24h();
          break;
        case 'appointment-reminder-1h':
          await this.handleAppointmentReminder1h();
          break;
        default:
          this.logger.warn(`Unknown scheduled job type: ${type}`);
      }
    } catch (error) {
      this.logger.error(`Scheduled job ${type} failed: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Check Redis for idle sessions > 30min, revoke + audit log
   */
  private async handleSessionTimeoutCheck(): Promise<void> {
    const activeSessions = await this.sessionRepo.find({
      where: { isRevoked: false, expiresAt: MoreThan(new Date()) },
    });

    let revokedCount = 0;
    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);

    for (const session of activeSessions) {
      // Check last activity from cache
      const lastActivity = await this.cacheManager.get<string>(
        `session:${session.userId}:lastActivity`,
      );

      // Validate parsed date if from cache
      let lastActiveAt = session.lastActivityAt;
      if (lastActivity) {
        const parsedDate = new Date(lastActivity);
        if (!isNaN(parsedDate.getTime())) {
          lastActiveAt = parsedDate;
        } else {
          this.logger.warn(
            `Invalid date in cache for session ${session.id}: ${lastActivity}. Using DB value.`,
          );
        }
      }

      if (lastActiveAt && lastActiveAt < thirtyMinAgo) {
        await this.sessionRepo.update(session.id, { isRevoked: true });

        await this.auditLogRepo.save(
          this.auditLogRepo.create({
            action: 'LOGOUT',
            entityType: 'user_session',
            entityId: session.id,
            actorId: SYSTEM_ACTOR_ID,
            newValue: JSON.stringify({ reason: 'session_timeout', inactiveMinutes: 30 }),
          }),
        );

        revokedCount++;
      }
    }

    this.logger.log(`Session timeout check: revoked ${revokedCount} idle sessions`);
  }

  /**
   * Delete expired OTPs, reset tokens, revoked sessions
   */
  private async handleTokenCleanup(): Promise<void> {
    const now = new Date();

    // Delete expired OTPs
    const otpResult = await this.otpRepo.delete({
      expiresAt: LessThan(now),
    });

    // Delete expired password reset tokens
    const resetResult = await this.resetTokenRepo.delete({
      expiresAt: LessThan(now),
    });

    // Delete revoked sessions older than 24 hours
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const sessionResult = await this.sessionRepo.delete({
      isRevoked: true,
      createdAt: LessThan(dayAgo),
    });

    this.logger.log(
      `Token cleanup: ${otpResult.affected ?? 0} OTPs, ` +
        `${resetResult.affected ?? 0} reset tokens, ` +
        `${sessionResult.affected ?? 0} revoked sessions deleted`,
    );
  }

  /**
   * Archive old audit logs per retention policy (Sec 7.5/7.9)
   *
   * Retention: 7 years (HIPAA 6yr + 1yr safety margin).
   * Covers SOC 2 (~1yr), RA 10173 PH DPA (5yr), HIPAA (6yr).
   * User story PV-AUD-003 specifies configurable retention (min 1yr, default 2yr, max 7yr).
   * Until the configurable UI ships (Sprint 9), 7yr is the safe ceiling.
   */
  private async handleAuditRetention(): Promise<void> {
    const sevenYearsAgo = new Date();
    sevenYearsAgo.setFullYear(sevenYearsAgo.getFullYear() - 7);

    // Delete audit logs older than 7 years
    const result = await this.auditLogRepo.delete({
      createdAt: LessThan(sevenYearsAgo),
    });

    this.logger.log(`Audit retention: deleted ${result.affected ?? 0} logs older than 7 years`);
  }

  /**
   * Anonymize deleted accounts > 90 days (Sec 7.5)
   */
  private async handleAccountAnonymization(): Promise<void> {
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

    // Find soft-deleted users older than 90 days that haven't been anonymized
    const deletedUsers = await this.userRepo
      .createQueryBuilder('user')
      .where('user.deleted_at IS NOT NULL')
      .andWhere('user.deleted_at < :cutoff', { cutoff: ninetyDaysAgo })
      .andWhere('user.email NOT LIKE :pattern', { pattern: 'anonymized-%' })
      .getMany();

    let anonymizedCount = 0;
    for (const user of deletedUsers) {
      await this.userRepo.update(user.id, {
        email: `anonymized-${user.id}@deleted.local`,
        firstName: 'Anonymized',
        lastName: 'User',
        passwordHash: 'ANONYMIZED',
        refreshToken: null,
        entraId: null,
      });
      anonymizedCount++;
    }

    this.logger.log(`Account anonymization: anonymized ${anonymizedCount} users deleted > 90 days`);
  }

  /**
   * Check sessions starting in 24hr, send push + email reminders
   */
  private async handleAppointmentReminder24h(): Promise<void> {
    const now = new Date();
    const in23h = new Date(now.getTime() + 23 * 60 * 60 * 1000);
    const in25h = new Date(now.getTime() + 25 * 60 * 60 * 1000);

    await this.sendAppointmentReminders(in23h, in25h, '24h');
  }

  /**
   * Check sessions starting in 1hr, send push + email reminders
   */
  private async handleAppointmentReminder1h(): Promise<void> {
    const now = new Date();
    const in45m = new Date(now.getTime() + 45 * 60 * 1000);
    const in75m = new Date(now.getTime() + 75 * 60 * 1000);

    await this.sendAppointmentReminders(in45m, in75m, '1h');
  }

  private async sendAppointmentReminders(
    windowStart: Date,
    windowEnd: Date,
    reminderType: string,
  ): Promise<void> {
    const upcomingSessions = await this.appointmentRepo.find({
      where: {
        scheduledAt: Between(windowStart, windowEnd),
        status: 'scheduled',
        deletedAt: IsNull(),
      },
      relations: ['case', 'provider'],
    });

    let sentCount = 0;
    for (const session of upcomingSessions) {
      if (!session.case?.employeeId) continue;

      // Check if reminder already sent (idempotency via cache)
      const cacheKey = `reminder:${reminderType}:${session.id}`;
      const alreadySent = await this.cacheManager.get(cacheKey);
      if (alreadySent) {
        this.logger.debug(
          `Skipping duplicate reminder for session ${session.id} (${reminderType})`,
        );
        continue;
      }

      const employeeId = session.case.employeeId;
      const providerName = session.provider
        ? `${session.provider.firstName} ${session.provider.lastName}`
        : 'your counselor';
      const scheduledAt = session.scheduledAt.toLocaleString();

      // Send push notification
      const tokens = await this.pushTokenRepo.find({
        where: { employeeId, isActive: true, deletedAt: IsNull() },
      });

      for (const token of tokens) {
        await this.notificationQueue.add(
          'send-push',
          {
            platform: token.platform,
            token: token.token,
            title: 'Upcoming Session Reminder',
            body:
              reminderType === '24h'
                ? `You have a session with ${providerName} tomorrow at ${scheduledAt}`
                : `Your session with ${providerName} starts in 1 hour at ${scheduledAt}`,
            data: { sessionId: session.id, type: `reminder_${reminderType}` },
          },
          {
            // Deduplicate push notifications via BullMQ jobId
            jobId: `reminder-push-${reminderType}-${session.id}-${token.id}`,
          },
        );
      }

      // Queue email reminder with deduplication
      await this.emailQueue.add(
        'send-reminder',
        {
          to: session.case.employeeId, // resolved by email processor
          subject: `Session Reminder - ${reminderType === '24h' ? 'Tomorrow' : 'Starting Soon'}`,
          htmlContent: `<p>Your session with <strong>${providerName}</strong> is scheduled for <strong>${scheduledAt}</strong>.</p>`,
        },
        {
          // Deduplicate email reminders via BullMQ jobId
          jobId: `reminder-email-${reminderType}-${session.id}`,
        },
      );

      // Mark reminder as sent in cache (expires after 48 hours)
      await this.cacheManager.set(cacheKey, true, 48 * 60 * 60 * 1000);
      sentCount++;
    }

    this.logger.log(
      `Appointment reminder (${reminderType}): sent ${sentCount} reminders for sessions in window`,
    );
  }
}
