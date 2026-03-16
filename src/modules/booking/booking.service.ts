import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Repository, IsNull, Between } from 'typeorm';
import { Queue } from 'bullmq';
import {
  Session,
  Case,
  Provider,
  ProviderAvailability,
  Contract,
  DataPrivacyConsent,
  ProgramScope,
  Employee,
} from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { CreateBookingDto, RescheduleBookingDto, CancelBookingDto, RecordConsentDto } from './dto';

@Injectable()
export class BookingService {
  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    @InjectRepository(Case)
    private readonly caseRepository: Repository<Case>,
    @InjectRepository(Provider)
    private readonly providerRepository: Repository<Provider>,
    @InjectRepository(ProviderAvailability)
    private readonly availabilityRepository: Repository<ProviderAvailability>,
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(DataPrivacyConsent)
    private readonly consentRepository: Repository<DataPrivacyConsent>,
    @InjectRepository(ProgramScope)
    private readonly programScopeRepository: Repository<ProgramScope>,
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    @InjectQueue('notification')
    private readonly notificationQueue: Queue,
    private readonly auditService: AuditService,
  ) {}

  // ──────────────────────────────────────────────
  // Existing endpoints
  // ──────────────────────────────────────────────

  async getAvailableSlots(providerId: string, date: string) {
    const provider = await this.providerRepository.findOne({
      where: { id: providerId, isActive: true, deletedAt: IsNull() },
    });
    if (!provider) {
      throw new NotFoundException('Provider not found');
    }

    const targetDate = new Date(date);
    const dayOfWeek = targetDate.getDay();

    // Get recurring availability for this day
    const availability = await this.availabilityRepository.find({
      where: [
        { providerId, dayOfWeek, isRecurring: true, isBlocked: false, deletedAt: IsNull() },
        { providerId, specificDate: targetDate, isBlocked: false, deletedAt: IsNull() },
      ],
    });

    // Get blocked dates
    const blocked = await this.availabilityRepository.find({
      where: { providerId, specificDate: targetDate, isBlocked: true, deletedAt: IsNull() },
    });

    if (blocked.length > 0) {
      return { date, slots: [], message: 'Provider is unavailable on this date' };
    }

    // Get existing sessions for the date
    const dayStart = new Date(date + 'T00:00:00Z');
    const dayEnd = new Date(date + 'T23:59:59Z');
    const existingSessions = await this.sessionRepository.find({
      where: {
        providerId,
        scheduledAt: Between(dayStart, dayEnd),
        status: 'scheduled',
        deletedAt: IsNull(),
      },
    });

    const bookedTimes = new Set(existingSessions.map((s) => s.scheduledAt.toISOString()));

    // Generate 1-hour slots from availability windows
    const slots: { startTime: string; endTime: string; available: boolean }[] = [];
    for (const avail of availability) {
      const [startH, startM] = avail.startTime.split(':').map(Number);
      const [endH] = avail.endTime.split(':').map(Number);

      for (let h = startH; h < endH; h++) {
        const slotStart = new Date(
          date + `T${String(h).padStart(2, '0')}:${String(startM).padStart(2, '0')}:00Z`,
        );
        const slotEnd = new Date(slotStart.getTime() + 60 * 60 * 1000);

        slots.push({
          startTime: slotStart.toISOString(),
          endTime: slotEnd.toISOString(),
          available: !bookedTimes.has(slotStart.toISOString()),
        });
      }
    }

    return { date, providerId, slots };
  }

  async createBooking(employeeId: string, dto: CreateBookingDto) {
    // Verify case belongs to employee
    const caseEntity = await this.caseRepository.findOne({
      where: { id: dto.caseId, employeeId, deletedAt: IsNull() },
    });
    if (!caseEntity) {
      throw new NotFoundException('Case not found');
    }

    // Check consent exists
    const consent = await this.consentRepository.findOne({
      where: { employeeId, isAccepted: true, deletedAt: IsNull() },
    });
    if (!consent) {
      throw new BadRequestException('Data privacy consent is required before booking');
    }

    // Check session limit
    const contract = await this.contractRepository.findOne({
      where: { accountId: caseEntity.accountId, status: 'active', deletedAt: IsNull() },
      order: { endDate: 'DESC' },
    });
    if (contract) {
      const sessionsUsed = await this.sessionRepository.count({
        where: { caseId: dto.caseId, deletedAt: IsNull() },
      });
      const limit = contract.sessionLimit || 0;
      if (limit > 0 && sessionsUsed >= limit) {
        throw new BadRequestException('Session limit reached for this contract');
      }
    }

    // Verify provider is available
    const provider = await this.providerRepository.findOne({
      where: { id: dto.providerId, isActive: true, deletedAt: IsNull() },
    });
    if (!provider) {
      throw new NotFoundException('Provider not found');
    }

    // Get next session number
    const lastSession = await this.sessionRepository.findOne({
      where: { caseId: dto.caseId, deletedAt: IsNull() },
      order: { sessionNumber: 'DESC' },
    });
    const sessionNumber = (lastSession?.sessionNumber ?? 0) + 1;

    const session = this.sessionRepository.create({
      caseId: dto.caseId,
      providerId: dto.providerId,
      scheduledAt: new Date(dto.scheduledAt),
      sessionNumber,
      sessionType: dto.sessionType || 'face_to_face',
      status: 'scheduled',
      createdBy: employeeId,
    });

    const saved = await this.sessionRepository.save(session);

    // Queue booking confirmation notification
    await this.notificationQueue.add('booking-confirmation', {
      employeeId,
      sessionId: saved.id,
      providerId: dto.providerId,
      scheduledAt: dto.scheduledAt,
    });

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'session',
      entityId: saved.id,
      actorId: employeeId,
      newValue: { caseId: dto.caseId, providerId: dto.providerId, scheduledAt: dto.scheduledAt },
    });

    return saved;
  }

  async reschedule(sessionId: string, employeeId: string, dto: RescheduleBookingDto) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, status: 'scheduled', deletedAt: IsNull() },
      relations: ['case'],
    });
    if (!session || session.case.employeeId !== employeeId) {
      throw new NotFoundException('Session not found');
    }

    // Check for late reschedule (< 24hrs before)
    const hoursUntilSession = (session.scheduledAt.getTime() - Date.now()) / (1000 * 60 * 60);
    const isLateReschedule = hoursUntilSession < 24;

    const oldScheduledAt = session.scheduledAt;
    session.scheduledAt = new Date(dto.newScheduledAt);
    session.attendance = 'rescheduled';
    session.cancellationReason = dto.reason || null;

    await this.sessionRepository.save(session);

    // Create a new session at the new time
    const newSession = this.sessionRepository.create({
      caseId: session.caseId,
      providerId: session.providerId,
      scheduledAt: new Date(dto.newScheduledAt),
      sessionNumber: session.sessionNumber,
      sessionType: session.sessionType,
      status: 'scheduled',
      createdBy: employeeId,
    });
    const savedNew = await this.sessionRepository.save(newSession);

    // Mark old session as cancelled
    session.status = 'cancelled';
    await this.sessionRepository.save(session);

    await this.notificationQueue.add('booking-rescheduled', {
      employeeId,
      sessionId: savedNew.id,
      oldScheduledAt: oldScheduledAt.toISOString(),
      newScheduledAt: dto.newScheduledAt,
      isLateReschedule,
    });

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'session',
      entityId: sessionId,
      actorId: employeeId,
      newValue: { rescheduledTo: dto.newScheduledAt, isLateReschedule },
    });

    return { rescheduled: savedNew, isLateReschedule };
  }

  async cancel(sessionId: string, employeeId: string, dto: CancelBookingDto) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, status: 'scheduled', deletedAt: IsNull() },
      relations: ['case'],
    });
    if (!session || session.case.employeeId !== employeeId) {
      throw new NotFoundException('Session not found');
    }

    session.status = 'cancelled';
    session.attendance = 'cancelled';
    session.cancellationReason = dto.reason;
    session.cancelledBy = 'client';

    const cancelled = await this.sessionRepository.save(session);

    await this.notificationQueue.add('booking-cancelled', {
      employeeId,
      sessionId: cancelled.id,
      reason: dto.reason,
    });

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'session',
      entityId: sessionId,
      actorId: employeeId,
      newValue: { status: 'cancelled', reason: dto.reason },
    });

    return cancelled;
  }

  async getMyBookings(employeeId: string) {
    const cases = await this.caseRepository.find({
      where: { employeeId, deletedAt: IsNull() },
      select: ['id'],
    });

    if (cases.length === 0) return [];

    const caseIds = cases.map((c) => c.id);

    return this.sessionRepository
      .createQueryBuilder('session')
      .leftJoinAndSelect('session.provider', 'provider')
      .leftJoinAndSelect('session.case', 'case')
      .where('session.case_id IN (:...caseIds)', { caseIds })
      .andWhere('session.deleted_at IS NULL')
      .orderBy('session.scheduled_at', 'DESC')
      .getMany();
  }

  // ──────────────────────────────────────────────
  // New endpoints
  // ──────────────────────────────────────────────

  async getServices(employeeId: string) {
    const employee = await this.employeeRepository.findOne({
      where: { id: employeeId, deletedAt: IsNull() },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    // Find active contract for this employee's account
    const contract = await this.contractRepository.findOne({
      where: { accountId: employee.accountId, status: 'active', deletedAt: IsNull() },
      order: { endDate: 'DESC' },
    });

    if (!contract) {
      return [];
    }

    // Get program scopes (services available under the contract)
    const scopes = await this.programScopeRepository.find({
      where: { contractId: contract.id, isActive: true, deletedAt: IsNull() },
      relations: ['serviceCode'],
    });

    return scopes
      .filter((scope) => scope.serviceCode && scope.serviceCode.isActive)
      .map((scope) => ({
        id: scope.serviceCode.id,
        code: scope.serviceCode.code,
        name: scope.serviceCode.name,
        description: scope.serviceCode.description,
        category: scope.serviceCode.category,
        mode: scope.mode,
        sessionsIncludedEmployee: scope.sessionsIncludedEmployee,
        sessionsIncludedDependent: scope.sessionsIncludedDependent,
      }));
  }

  async getCounselors(serviceCode?: string) {
    const query = this.providerRepository
      .createQueryBuilder('provider')
      .where('provider.is_active = :active', { active: true })
      .andWhere('provider.deleted_at IS NULL');

    if (serviceCode) {
      // Filter providers whose specializations include this service code
      query.andWhere('provider.specializations ILIKE :serviceCode', {
        serviceCode: `%${serviceCode}%`,
      });
    }

    const providers = await query
      .orderBy('provider.last_name', 'ASC')
      .addOrderBy('provider.first_name', 'ASC')
      .getMany();

    return providers.map((p) => ({
      id: p.id,
      firstName: p.firstName,
      lastName: p.lastName,
      specializations: p.specializations,
      credentials: p.credentials,
      photoUrl: p.photoUrl,
      bio: p.bio,
    }));
  }

  async getPastSessions(employeeId: string) {
    const cases = await this.caseRepository.find({
      where: { employeeId, deletedAt: IsNull() },
      select: ['id'],
    });

    if (cases.length === 0) return [];

    const caseIds = cases.map((c) => c.id);

    return this.sessionRepository
      .createQueryBuilder('session')
      .leftJoinAndSelect('session.provider', 'provider')
      .leftJoinAndSelect('session.case', 'case')
      .where('session.case_id IN (:...caseIds)', { caseIds })
      .andWhere('session.status IN (:...statuses)', {
        statuses: ['completed', 'cancelled', 'no_show'],
      })
      .andWhere('session.deleted_at IS NULL')
      .orderBy('session.scheduled_at', 'DESC')
      .getMany();
  }

  async getSessionById(sessionId: string, employeeId: string) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, deletedAt: IsNull() },
      relations: ['provider', 'case'],
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    // Verify the session belongs to the employee
    if (session.case.employeeId !== employeeId) {
      throw new NotFoundException('Session not found');
    }

    return {
      id: session.id,
      sessionNumber: session.sessionNumber,
      scheduledAt: session.scheduledAt,
      completedAt: session.completedAt,
      duration: session.duration,
      status: session.status,
      sessionType: session.sessionType,
      attendance: session.attendance,
      followUpRequired: session.followUpRequired,
      followUpNotes: session.followUpNotes,
      cancellationReason: session.cancellationReason,
      cancelledBy: session.cancelledBy,
      provider: session.provider
        ? {
            id: session.provider.id,
            firstName: session.provider.firstName,
            lastName: session.provider.lastName,
            specializations: session.provider.specializations,
            credentials: session.provider.credentials,
            photoUrl: session.provider.photoUrl,
          }
        : null,
      case: {
        id: session.case.id,
        caseNumber: session.case.caseNumber,
        status: session.case.status,
      },
    };
  }

  async recordConsent(employeeId: string, dto: RecordConsentDto, ipAddress: string) {
    const consent = this.consentRepository.create({
      employeeId,
      version: dto.version,
      consentText: dto.consentText,
      isAccepted: dto.isAccepted,
      acceptedAt: dto.isAccepted ? new Date() : null,
      ipAddress,
      createdBy: employeeId,
    });

    const saved = await this.consentRepository.save(consent);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'data_privacy_consent',
      entityId: saved.id,
      actorId: employeeId,
      newValue: { version: dto.version, isAccepted: dto.isAccepted },
    });

    return saved;
  }

  async getConsentStatus(employeeId: string) {
    const latestConsent = await this.consentRepository.findOne({
      where: { employeeId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });

    if (!latestConsent) {
      return { hasConsented: false, latestConsent: null };
    }

    return {
      hasConsented: latestConsent.isAccepted,
      latestConsent: {
        id: latestConsent.id,
        version: latestConsent.version,
        isAccepted: latestConsent.isAccepted,
        acceptedAt: latestConsent.acceptedAt,
        createdAt: latestConsent.createdAt,
      },
    };
  }
}
