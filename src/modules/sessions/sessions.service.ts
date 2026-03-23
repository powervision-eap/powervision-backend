import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Repository, IsNull, Between } from 'typeorm';
import { Session, Contract } from '@/database/entities';
import { CreateSessionDto, UpdateSessionDto, CompleteSessionDto, RecordAttendanceDto } from './dto';
import { AuditService } from '../audit/audit.service';
import { PaginatedResponseDto } from '@/common/dto';

@Injectable()
export class SessionsService {
  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectQueue('notification')
    private readonly notificationQueue: Queue,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateSessionDto, actorId: string): Promise<Session> {
    const session = this.sessionRepository.create({
      ...dto,
      scheduledAt: new Date(dto.scheduledAt),
      createdBy: actorId,
    });

    const saved = await this.sessionRepository.save(session);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'session',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async findAll(page = 1, limit = 20): Promise<PaginatedResponseDto<Session>> {
    const [data, total] = await this.sessionRepository.findAndCount({
      where: { deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findById(id: string): Promise<Session> {
    const session = await this.sessionRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!session) {
      throw new NotFoundException(`Session ${id} not found`);
    }

    return session;
  }

  async findByCaseId(caseId: string, page = 1, limit = 20): Promise<PaginatedResponseDto<Session>> {
    const [data, total] = await this.sessionRepository.findAndCount({
      where: { caseId, deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { sessionNumber: 'ASC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async update(id: string, dto: UpdateSessionDto, actorId: string): Promise<Session> {
    const session = await this.findById(id);

    Object.assign(session, dto, { updatedBy: actorId });
    if (dto.scheduledAt) {
      session.scheduledAt = new Date(dto.scheduledAt);
    }

    const updated = await this.sessionRepository.save(session);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'session',
      entityId: id,
      actorId,
      oldValue: session,
      newValue: updated,
    });

    return updated;
  }

  /**
   * Complete a session and increment contract's sessionsUsed
   */
  async complete(id: string, dto: CompleteSessionDto, actorId: string): Promise<Session> {
    const session = await this.sessionRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['case', 'case.account'],
    });

    if (!session) {
      throw new NotFoundException(`Session ${id} not found`);
    }

    if (session.status === 'completed') {
      throw new BadRequestException(`Session ${id} is already completed`);
    }

    // Update session
    session.status = 'completed';
    session.completedAt = new Date();
    session.duration = dto.duration;
    if (dto.notes) {
      session.notes = dto.notes;
    }
    session.updatedBy = actorId;

    const updated = await this.sessionRepository.save(session);

    // Increment contract sessionsUsed if there's an active contract for this account
    if (session.case?.account) {
      const contract = await this.contractRepository.findOne({
        where: {
          accountId: session.case.account.id,
          status: 'active',
          deletedAt: IsNull(),
        },
        order: { startDate: 'DESC' },
      });

      if (contract) {
        contract.sessionsUsed = (contract.sessionsUsed || 0) + 1;
        contract.updatedBy = actorId;
        await this.contractRepository.save(contract);

        await this.auditService.log({
          action: 'UPDATE',
          entityType: 'contract',
          entityId: contract.id,
          actorId,
          oldValue: { sessionsUsed: contract.sessionsUsed - 1 },
          newValue: { sessionsUsed: contract.sessionsUsed },
        });
      }
    }

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'session',
      entityId: id,
      actorId,
      oldValue: { status: 'scheduled', completedAt: null, duration: null },
      newValue: {
        status: 'completed',
        completedAt: updated.completedAt,
        duration: updated.duration,
      },
    });

    // S3 — Queue survey invitation after session completion (PII-safe: ID only).
    if (session.case?.employeeId) {
      await this.notificationQueue.add('survey-invitation', {
        employeeId: session.case.employeeId,
        sessionId: id,
      });
    }

    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const session = await this.findById(id);
    await this.sessionRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'session',
      entityId: id,
      actorId,
      oldValue: session,
    });
  }

  // --- Phase 6: Provider Portal ---

  async recordAttendance(id: string, dto: RecordAttendanceDto, actorId: string): Promise<Session> {
    const session = await this.findById(id);

    session.attendance = dto.attendance;
    if (dto.problemCategoryId) session.problemCategoryId = dto.problemCategoryId;
    if (dto.followUpRequired !== undefined) session.followUpRequired = dto.followUpRequired;
    if (dto.followUpNotes) session.followUpNotes = dto.followUpNotes;
    if (dto.notes) session.notes = dto.notes;

    if (dto.attendance === 'completed') {
      session.status = 'completed';
      session.completedAt = new Date();
      if (dto.duration) session.duration = dto.duration;
    } else if (dto.attendance === 'no_show') {
      session.status = 'no_show';
      if (dto.noShowNotes) session.noShowNotes = dto.noShowNotes;
    } else if (dto.attendance === 'cancelled') {
      session.status = 'cancelled';
      if (dto.cancellationReason) session.cancellationReason = dto.cancellationReason;
      if (dto.cancelledBy) session.cancelledBy = dto.cancelledBy;
    }

    session.updatedBy = actorId;
    const updated = await this.sessionRepository.save(session);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'session',
      entityId: id,
      actorId,
      newValue: { attendance: dto.attendance, status: updated.status },
    });

    return updated;
  }

  async findByProviderId(
    providerId: string,
    page = 1,
    limit = 20,
  ): Promise<PaginatedResponseDto<Session>> {
    const [data, total] = await this.sessionRepository.findAndCount({
      where: { providerId, deletedAt: IsNull() },
      relations: ['case'],
      skip: (page - 1) * limit,
      take: limit,
      order: { scheduledAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async getProviderSchedule(providerId: string, start: string, end: string): Promise<Session[]> {
    return this.sessionRepository.find({
      where: {
        providerId,
        scheduledAt: Between(new Date(start), new Date(end)),
        deletedAt: IsNull(),
      },
      relations: ['case'],
      order: { scheduledAt: 'ASC' },
    });
  }

  async findUnscheduled(page = 1, limit = 20): Promise<PaginatedResponseDto<Session>> {
    const [data, total] = await this.sessionRepository
      .createQueryBuilder('session')
      .where('session.provider_id IS NULL')
      .andWhere('session.deleted_at IS NULL')
      .andWhere('session.status = :status', { status: 'scheduled' })
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('session.scheduled_at', 'ASC')
      .getManyAndCount();

    return new PaginatedResponseDto(data, total, page, limit);
  }

  /**
   * Reschedule a session. Requires at least 24 hours notice before the current scheduled time.
   */
  async reschedule(id: string, newScheduledAt: string, actorId: string): Promise<Session> {
    const session = await this.findById(id);
    const now = new Date();
    const sessionTime = new Date(session.scheduledAt);
    const hoursUntilSession = (sessionTime.getTime() - now.getTime()) / (1000 * 60 * 60);

    if (hoursUntilSession < 24) {
      throw new BadRequestException(
        'Rescheduling requires at least 24 hours notice before the session',
      );
    }

    const oldScheduledAt = session.scheduledAt;
    session.scheduledAt = new Date(newScheduledAt);
    session.updatedBy = actorId;
    const updated = await this.sessionRepository.save(session);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'session',
      entityId: id,
      actorId,
      oldValue: { scheduledAt: oldScheduledAt },
      newValue: { scheduledAt: updated.scheduledAt, action: 'rescheduled' },
    });

    return updated;
  }

  async assignProvider(
    id: string,
    providerId: string,
    scheduledAt: string | null,
    actorId: string,
  ): Promise<Session> {
    const session = await this.findById(id);

    // TODO: S3 — Wire conflict detection before provider assignment.
    // const conflicts = await this.conflictService.detectConflicts(providerId, session.scheduledAt, 60);
    // if (conflicts.hasConflict) { throw new ConflictException({ message: 'Scheduling conflict', conflicts }); }

    session.providerId = providerId;
    if (scheduledAt) {
      session.scheduledAt = new Date(scheduledAt);
    }
    session.updatedBy = actorId;
    const updated = await this.sessionRepository.save(session);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'session',
      entityId: id,
      actorId,
      newValue: { providerId, scheduledAt: updated.scheduledAt },
    });

    return updated;
  }

  async checkSessionLimit(
    caseId: string,
  ): Promise<{ used: number; included: number; warning: boolean; blocked: boolean }> {
    const session = await this.sessionRepository.findOne({
      where: { caseId, deletedAt: IsNull() },
      relations: ['case'],
    });

    if (!session?.case) {
      return { used: 0, included: 0, warning: false, blocked: false };
    }

    const contract = await this.contractRepository.findOne({
      where: { accountId: session.case.accountId, status: 'active', deletedAt: IsNull() },
      order: { startDate: 'DESC' },
    });

    if (!contract) {
      return { used: 0, included: 0, warning: false, blocked: false };
    }

    const used = contract.sessionsUsed || 0;
    const included = contract.sessionLimit || 0;

    return {
      used,
      included,
      warning: included > 0 && used >= included * 0.8,
      blocked: included > 0 && used >= included,
    };
  }
}
