import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Repository, IsNull } from 'typeorm';
import { Queue } from 'bullmq';
import { PushNotificationToken, Session } from '@/database/entities';
import { AuditService } from '@/modules/audit/audit.service';
import { RegisterTokenDto } from './dto';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(PushNotificationToken)
    private readonly tokenRepository: Repository<PushNotificationToken>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    @InjectQueue('notification')
    private readonly notificationQueue: Queue,
    private readonly auditService: AuditService,
  ) {}

  async registerToken(employeeId: string, dto: RegisterTokenDto) {
    // Deactivate existing tokens for this device
    await this.tokenRepository.update(
      { employeeId, platform: dto.platform, isActive: true },
      { isActive: false },
    );

    const tokenEntity = this.tokenRepository.create({
      employeeId,
      platform: dto.platform,
      token: dto.token,
      isActive: true,
      createdBy: employeeId,
    });

    const saved = await this.tokenRepository.save(tokenEntity);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'push_notification_token',
      entityId: saved.id,
      actorId: employeeId,
      newValue: { platform: dto.platform },
    });

    return saved;
  }

  async unregisterToken(employeeId: string, token: string) {
    const result = await this.tokenRepository.update(
      { employeeId, token, isActive: true },
      { isActive: false },
    );

    // Only audit when a row was actually deactivated; skip when the token
    // didn't exist so we don't emit an audit entry with no matching entity.
    if ((result.affected ?? 0) > 0) {
      await this.auditService.log({
        action: 'UPDATE',
        entityType: 'push_notification_token',
        // No UUID available from a criteria-based update — column is nullable.
        entityId: null,
        actorId: employeeId,
        newValue: { isActive: false },
      });
    }

    return { unregistered: true };
  }

  async getActiveTokens(employeeId: string) {
    return this.tokenRepository.find({
      where: { employeeId, isActive: true, deletedAt: IsNull() },
    });
  }

  async sendPushNotification(
    employeeId: string,
    title: string,
    body: string,
    data?: Record<string, string>,
  ) {
    const tokens = await this.getActiveTokens(employeeId);

    if (tokens.length === 0) {
      this.logger.debug(`No active push tokens for employee ${employeeId}`);
      return;
    }

    // Queue push notification for each active token
    for (const tokenRecord of tokens) {
      await this.notificationQueue.add('send-push', {
        platform: tokenRecord.platform,
        token: tokenRecord.token,
        title,
        body,
        data,
      });
    }

    this.logger.log(`Queued ${tokens.length} push notifications for employee ${employeeId}`);
  }

  async sendAppointmentReminder(hoursBeforeLabel: string) {
    const now = new Date();
    let targetStart: Date;
    let targetEnd: Date;

    if (hoursBeforeLabel === '24h') {
      // Sessions starting in 23-25 hours
      targetStart = new Date(now.getTime() + 23 * 60 * 60 * 1000);
      targetEnd = new Date(now.getTime() + 25 * 60 * 60 * 1000);
    } else {
      // Sessions starting in 45-75 minutes
      targetStart = new Date(now.getTime() + 45 * 60 * 1000);
      targetEnd = new Date(now.getTime() + 75 * 60 * 1000);
    }

    const sessions = await this.sessionRepository
      .createQueryBuilder('session')
      .innerJoinAndSelect('session.case', 'c')
      .innerJoinAndSelect('session.provider', 'provider')
      .where('session.status = :status', { status: 'scheduled' })
      .andWhere('session.scheduled_at BETWEEN :start AND :end', {
        start: targetStart,
        end: targetEnd,
      })
      .andWhere('session.deleted_at IS NULL')
      .getMany();

    this.logger.log(`Found ${sessions.length} sessions for ${hoursBeforeLabel} reminder`);

    for (const session of sessions) {
      const providerName = `${session.provider.firstName} ${session.provider.lastName}`;
      const timeStr = session.scheduledAt.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });

      await this.sendPushNotification(
        session.case.employeeId,
        'Appointment Reminder',
        hoursBeforeLabel === '24h'
          ? `Your session with ${providerName} is tomorrow at ${timeStr}`
          : `Your session with ${providerName} starts in 1 hour at ${timeStr}`,
        { sessionId: session.id, type: 'appointment_reminder' },
      );
    }

    return { sessionsNotified: sessions.length };
  }
}
