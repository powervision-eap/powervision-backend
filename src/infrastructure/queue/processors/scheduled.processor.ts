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
  Contract,
  AccountPoc,
  Provider,
} from '@/database/entities';
import { SYSTEM_ACTOR_ID } from '@/common/constants/system.constants';

interface ScheduledJobData {
  type: string;
}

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
    @InjectRepository(Contract)
    private readonly contractRepo: Repository<Contract>,
    @InjectRepository(AccountPoc)
    private readonly pocRepo: Repository<AccountPoc>,
    @InjectRepository(Provider)
    private readonly providerRepo: Repository<Provider>,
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
        case 'contract-expiry-check':
          await this.handleContractExpiryCheck();
          break;
        case 'license-expiry-check':
          await this.handleLicenseExpiryCheck();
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
   * Delete expired OTPs, reset tokens, and revoked sessions.
   *
   * Intentional hard deletes — these entities are ephemeral credentials
   * that do NOT extend BaseEntity (no deletedAt / soft-delete column).
   * Their lifecycle events are already audit-logged at creation and
   * verification time. Retaining expired rows provides no business value
   * and would bloat the tables.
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
      relations: ['case', 'case.employee', 'provider'],
    });

    let sentCount = 0;
    for (const session of upcomingSessions) {
      const employee = session.case?.employee;
      if (!employee?.email) continue;

      // Check if reminder already sent (idempotency via cache)
      const cacheKey = `reminder:${reminderType}:${session.id}`;
      const alreadySent = await this.cacheManager.get(cacheKey);
      if (alreadySent) {
        this.logger.debug(
          `Skipping duplicate reminder for session ${session.id} (${reminderType})`,
        );
        continue;
      }

      const providerName = session.provider
        ? `${session.provider.firstName} ${session.provider.lastName}`
        : 'your counselor';
      const scheduledAt = session.scheduledAt.toLocaleString();

      // Send push notification
      const tokens = await this.pushTokenRepo.find({
        where: { employeeId: employee.id, isActive: true, deletedAt: IsNull() },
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
          to: employee.email,
          templateCode: 'APPOINTMENT_REMINDER',
          templateVariables: {
            firstName: employee.firstName ?? '',
            providerName,
            scheduledAt,
            reminderType,
          },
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

  /**
   * Check for contracts expiring within 30 days (alert Account Manager)
   * and within 90 days (alert HR POC).
   * Runs weekly on Monday at 9am (PH time, UTC+8 → 01:00 UTC).
   * Uses cache-based idempotency to avoid duplicate alerts within the same window.
   */
  private async handleContractExpiryCheck(): Promise<void> {
    const now = new Date();
    const in90days = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

    // Find active contracts expiring within 90 days, join account + manager for email resolution
    const expiringContracts = await this.contractRepo
      .createQueryBuilder('contract')
      .leftJoinAndSelect('contract.account', 'account')
      .leftJoinAndSelect('account.manager', 'manager')
      .where('contract.status = :status', { status: 'active' })
      .andWhere('contract.end_date <= :in90days', { in90days })
      .andWhere('contract.end_date > :now', { now })
      .andWhere('contract.deleted_at IS NULL')
      .getMany();

    let alertsSent = 0;

    for (const contract of expiringContracts) {
      const daysUntilExpiry = Math.ceil(
        (new Date(contract.endDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
      );
      const isWithin30Days = daysUntilExpiry <= 30;
      const isWithin90Days = daysUntilExpiry <= 90;

      // --- 30-day alert: notify Account Manager ---
      if (isWithin30Days) {
        const cacheKey30 = `contract-expiry:${contract.id}:30`;
        const alreadyAlerted30 = await this.cacheManager.get(cacheKey30);
        if (!alreadyAlerted30) {
          const managerEmail = contract.account?.manager?.email ?? null;
          if (managerEmail) {
            const managerName = contract.account?.manager
              ? `${contract.account.manager.firstName} ${contract.account.manager.lastName}`
              : 'Account Manager';
            const accountName30 = contract.account?.name ?? contract.accountId;
            const expiryDate30 = new Date(contract.endDate).toLocaleDateString();
            await this.emailQueue.add(
              'send-contract-expiry-alert',
              {
                to: managerEmail,
                templateCode: 'CONTRACT_EXPIRY_ALERT',
                templateVariables: {
                  recipientName: managerName,
                  contractNumber: contract.contractNumber,
                  accountName: accountName30,
                  daysUntilExpiry: String(daysUntilExpiry),
                  expiryDate: expiryDate30,
                },
                contractId: contract.id,
                accountId: contract.accountId,
                alertWindow: 30,
                recipient: 'account_manager',
                subject: `⚠️ Contract Expiring Soon — ${contract.contractNumber} (${daysUntilExpiry} days)`,
                htmlContent:
                  `<p>Contract <strong>${contract.contractNumber}</strong> for account ` +
                  `<strong>${accountName30}</strong> will expire in ` +
                  `<strong>${daysUntilExpiry} day(s)</strong> on ` +
                  `<strong>${expiryDate30}</strong>.</p>` +
                  `<p>Please take action to renew or extend this contract.</p>`,
              },
              {
                jobId: `contract-expiry-30d-${contract.id}`,
              },
            );
            // Idempotency: expire cache after 8 days so it fires again next week only if still active
            await this.cacheManager.set(cacheKey30, true, 8 * 24 * 60 * 60 * 1000);
            alertsSent++;
          } else {
            this.logger.warn(
              `No account manager email found for account ${contract.accountId} (contract ${contract.contractNumber}); skipping 30-day alert`,
            );
          }
        }
      }

      // --- 90-day alert: notify HR POC ---
      if (isWithin90Days) {
        const cacheKey90 = `contract-expiry:${contract.id}:90`;
        const alreadyAlerted90 = await this.cacheManager.get(cacheKey90);
        if (!alreadyAlerted90) {
          // Look up active HR POC for this account
          const hrPoc = await this.pocRepo.findOne({
            where: { accountId: contract.accountId, isActive: true, deletedAt: IsNull() },
            order: { createdAt: 'ASC' },
          });

          if (hrPoc) {
            const pocName = `${hrPoc.firstName} ${hrPoc.lastName}`;
            const accountName90 = contract.account?.name ?? contract.accountId;
            const expiryDate90 = new Date(contract.endDate).toLocaleDateString();
            await this.emailQueue.add(
              'send-contract-expiry-alert',
              {
                to: hrPoc.email,
                templateCode: 'CONTRACT_EXPIRY_ALERT',
                templateVariables: {
                  recipientName: hrPoc.firstName,
                  contractNumber: contract.contractNumber,
                  accountName: accountName90,
                  daysUntilExpiry: String(daysUntilExpiry),
                  expiryDate: expiryDate90,
                },
                contractId: contract.id,
                accountId: contract.accountId,
                alertWindow: 90,
                recipient: 'hr_poc',
                recipientName: pocName,
                subject: `Contract Renewal Notice — ${contract.contractNumber} (${daysUntilExpiry} days remaining)`,
                htmlContent:
                  `<p>Dear ${hrPoc.firstName},</p>` +
                  `<p>This is an advance notice that contract <strong>${contract.contractNumber}</strong> ` +
                  `will expire in <strong>${daysUntilExpiry} day(s)</strong> on ` +
                  `<strong>${expiryDate90}</strong>.</p>` +
                  `<p>Your PowerVision account manager will be in touch regarding renewal options.</p>`,
              },
              {
                jobId: `contract-expiry-90d-${contract.id}`,
              },
            );
            await this.cacheManager.set(cacheKey90, true, 8 * 24 * 60 * 60 * 1000);
            alertsSent++;
          } else {
            this.logger.warn(
              `No active HR POC found for account ${contract.accountId} (contract ${contract.contractNumber})`,
            );
          }
        }
      }
    }

    this.logger.log(
      `Contract expiry check: found ${expiringContracts.length} expiring contracts, sent ${alertsSent} alerts`,
    );
  }

  /**
   * Check provider license expirations.
   * - Within 90 days → notify admin
   * - Within 30 days → notify admin + provider's linked user
   * - Past expiry   → log warning for manual review
   *
   * Runs daily at 2am UTC (see queue.module.ts).
   * Uses cache-based idempotency to avoid duplicate alerts within the same window.
   *
   * NOTE: Shell implemented in Sprint 3. Full alert routing (provider email lookup)
   * is deferred to Sprint 4 once provider-user linkage is confirmed.
   */
  private async handleLicenseExpiryCheck(): Promise<void> {
    const providers = await this.providerRepo.find({
      where: { providerStatus: 'active', deletedAt: IsNull() },
    });

    const now = new Date();
    const in90Days = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    let alertsSent = 0;
    let pastExpiryCount = 0;

    for (const provider of providers) {
      if (!Array.isArray(provider.licenses) || provider.licenses.length === 0) continue;

      for (const license of provider.licenses) {
        if (!license.licenseExpiration) continue;

        let expirationDate: Date;
        try {
          expirationDate = new Date(license.licenseExpiration);
          if (isNaN(expirationDate.getTime())) {
            this.logger.warn(
              `Provider ${provider.id}: invalid licenseExpiration value "${license.licenseExpiration}" — skipping`,
            );
            continue;
          }
        } catch {
          this.logger.warn(
            `Provider ${provider.id}: failed to parse licenseExpiration "${license.licenseExpiration}" — skipping`,
          );
          continue;
        }

        const licenseKey = `${provider.id}:${license.licenseNumber ?? 'unknown'}`;

        if (expirationDate <= now) {
          // Past expiry — log for manual review
          this.logger.warn(
            `Provider ${provider.id} license "${license.licenseNumber ?? 'unknown'}" ` +
              `(type: ${license.licenseType ?? 'unknown'}) expired on ${expirationDate.toISOString()}`,
          );
          pastExpiryCount++;
          continue;
        }

        const isWithin30Days = expirationDate <= in30Days;
        const isWithin90Days = expirationDate <= in90Days;

        // Resolve derived values once per license for both alert windows
        const provName = `${provider.firstName} ${provider.lastName}`;
        const licNum = license.licenseNumber ?? 'unknown';
        const licTyp = license.licenseType ?? 'unknown';
        const daysLeft = String(
          Math.ceil((expirationDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
        );
        const expDateStr = expirationDate.toLocaleDateString();

        if (isWithin30Days) {
          const cacheKey = `license-expiry:30d:${licenseKey}`;
          const alreadyAlerted = await this.cacheManager.get(cacheKey);
          if (!alreadyAlerted) {
            if (!provider.email) {
              this.logger.warn(
                `Provider ${provider.id} has no email — skipping 30-day license expiry alert`,
              );
            } else {
              await this.emailQueue.add(
                'send-license-expiry-alert',
                {
                  to: provider.email,
                  templateCode: 'LICENSE_EXPIRY_ALERT',
                  templateVariables: {
                    providerName: provName,
                    licenseNumber: licNum,
                    licenseType: licTyp,
                    expirationDate: expDateStr,
                    daysRemaining: daysLeft,
                  },
                  subject: `⚠️ License Expiring Soon — ${licTyp} #${licNum} (${daysLeft} days)`,
                  htmlContent:
                    `<p>Dear ${provName},</p>` +
                    `<p>Your <strong>${licTyp}</strong> license (<strong>${licNum}</strong>) ` +
                    `will expire on <strong>${expDateStr}</strong>.</p>` +
                    `<p>Please renew before expiration to avoid service disruption.</p>`,
                },
                { jobId: `license-expiry-30d-${licenseKey}` },
              );
            }
            await this.cacheManager.set(cacheKey, true, 8 * 24 * 60 * 60 * 1000);
            alertsSent++;
          }
        } else if (isWithin90Days) {
          const cacheKey = `license-expiry:90d:${licenseKey}`;
          const alreadyAlerted = await this.cacheManager.get(cacheKey);
          if (!alreadyAlerted) {
            if (!provider.email) {
              this.logger.warn(
                `Provider ${provider.id} has no email — skipping 90-day license expiry alert`,
              );
            } else {
              await this.emailQueue.add(
                'send-license-expiry-alert',
                {
                  to: provider.email,
                  templateCode: 'LICENSE_EXPIRY_ALERT',
                  templateVariables: {
                    providerName: provName,
                    licenseNumber: licNum,
                    licenseType: licTyp,
                    expirationDate: expDateStr,
                    daysRemaining: daysLeft,
                  },
                  subject: `License Expiry Notice — ${licTyp} #${licNum} (${daysLeft} days remaining)`,
                  htmlContent:
                    `<p>Dear ${provName},</p>` +
                    `<p>This is an advance notice that your <strong>${licTyp}</strong> license ` +
                    `(<strong>${licNum}</strong>) will expire on <strong>${expDateStr}</strong>.</p>` +
                    `<p>Please arrange for renewal to ensure uninterrupted service.</p>`,
                },
                { jobId: `license-expiry-90d-${licenseKey}` },
              );
            }
            await this.cacheManager.set(cacheKey, true, 8 * 24 * 60 * 60 * 1000);
            alertsSent++;
          }
        }
      }
    }

    this.logger.log(
      `License expiry check: scanned ${providers.length} providers, ` +
        `sent ${alertsSent} alerts, ${pastExpiryCount} past-expiry licenses flagged`,
    );
  }
}
