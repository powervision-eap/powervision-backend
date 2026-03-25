import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, Raw, ILike, Between, FindOptionsWhere } from 'typeorm';
import {
  Provider,
  ProviderAvailability,
  ServiceAssignment,
  Session,
  User,
} from '@/database/entities';
import {
  CreateProviderDto,
  UpdateProviderDto,
  CreateProviderAvailabilityDto,
  UpdateProviderAvailabilityDto,
  CreateServiceAssignmentDto,
} from './dto';
import { AuditService } from '../audit/audit.service';
import { PaginatedResponseDto } from '@/common/dto';

/** Role name that requires at least one license entry. */
const EAP_COUNSELOR_ROLE = 'EAPCounseling_Counselor';

@Injectable()
export class ProvidersService {
  constructor(
    @InjectRepository(Provider)
    private readonly providerRepository: Repository<Provider>,
    @InjectRepository(ProviderAvailability)
    private readonly availabilityRepository: Repository<ProviderAvailability>,
    @InjectRepository(ServiceAssignment)
    private readonly assignmentRepository: Repository<ServiceAssignment>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Checks whether the linked user has the EAP Counselor role.
   * Returns `true` when a license is required but none is provided.
   */
  private async validateLicenseForRole(
    userId: string | undefined | null,
    licenseNumber: string | undefined | null,
    licenses:
      | { licenseNumber?: string; licenseType?: string; licenseExpiration?: string }[]
      | undefined
      | null,
  ): Promise<void> {
    if (!userId) return;

    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['roleEntity'],
    });
    if (!user || user.roleEntity?.name !== EAP_COUNSELOR_ROLE) return;

    // At least one license entry must have a licenseNumber and licenseType
    const hasValidLicense =
      (licenseNumber && licenseNumber.trim().length > 0) ||
      (licenses ?? []).some((l) => l.licenseNumber?.trim() && l.licenseType?.trim());

    if (!hasValidLicense) {
      throw new BadRequestException(
        'EAP Counselors must have at least one license with a license number and license type.',
      );
    }
  }

  async create(dto: CreateProviderDto, actorId: string): Promise<Provider> {
    await this.validateLicenseForRole(dto.userId, dto.licenseNumber, dto.licenses);

    const provider = this.providerRepository.create({
      ...dto,
      email: dto.email?.toLowerCase().trim(),
      createdBy: actorId,
    });

    let saved: Provider;
    try {
      saved = await this.providerRepository.save(provider);
    } catch (err: unknown) {
      // PostgreSQL unique constraint violation code = 23505
      const pg = err as { code?: string; detail?: string };
      if (pg.code === '23505') {
        const detail = pg.detail ?? '';
        if (detail.includes('email')) {
          throw new ConflictException(`A provider with email "${dto.email}" already exists.`);
        }
        if (detail.includes('license_number')) {
          throw new ConflictException(
            `License number "${dto.licenseNumber}" is already assigned to another provider.`,
          );
        }
        if (detail.includes('personnel_id')) {
          throw new ConflictException(
            `Personnel ID "${dto.personnelId}" is already assigned to another provider.`,
          );
        }
        throw new ConflictException('A provider with one of these details already exists.');
      }
      throw err;
    }

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'provider',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async findAll(
    page = 1,
    limit = 20,
    specialization?: string,
    search?: string,
    language?: string,
  ): Promise<PaginatedResponseDto<Provider>> {
    // Build base AND conditions shared by every OR branch
    const base: FindOptionsWhere<Provider> = { deletedAt: IsNull() };

    if (specialization) {
      const s = specialization.trim();
      // Guard is on meaningful (trimmed) content length; whitespace-only strings
      // trim to '' and are silently ignored by the `if (s)` check below.
      if (s.length > 100) {
        throw new BadRequestException('specialization query param must be ≤ 100 characters');
      }
      if (s) {
        base.specializations = Raw((alias) => `${alias} @> :specs::jsonb`, {
          specs: JSON.stringify([s]),
        });
      }
    }

    if (language) {
      const l = language.trim();
      if (l.length > 20) {
        throw new BadRequestException('language query param must be ≤ 20 characters');
      }
      if (l) {
        base.languages = Raw((alias) => `${alias} @> :langs::jsonb`, {
          langs: JSON.stringify([l]),
        });
      }
    }

    // Full-text search across firstName, lastName, email, licenseNumber — each field is an
    // OR branch while still ANDing with the base conditions (deletedAt + optional specialization).
    let where: FindOptionsWhere<Provider>[];
    if (search?.trim()) {
      const term = search.trim();
      if (term.length > 100) {
        throw new BadRequestException('search query param must be ≤ 100 characters');
      }
      const pattern = `%${term}%`;
      where = [
        { ...base, firstName: ILike(pattern) },
        { ...base, lastName: ILike(pattern) },
        { ...base, email: ILike(pattern) },
        { ...base, licenseNumber: ILike(pattern) },
      ];
    } else {
      where = [base];
    }

    const [data, total] = await this.providerRepository.findAndCount({
      where,
      skip: (page - 1) * limit,
      take: limit,
      order: { lastName: 'ASC', firstName: 'ASC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  /**
   * Lightweight autocomplete — returns up to `limit` active providers whose
   * firstName, lastName, email, or licenseNumber matches `q`.
   * Only the fields needed for the suggestion chip are selected.
   */
  async suggest(q: string, limit = 8): Promise<Partial<Provider>[]> {
    const term = q.trim();
    if (!term || term.length < 2 || term.length > 100) return [];

    const pattern = `%${term}%`;
    return this.providerRepository.find({
      where: [
        { deletedAt: IsNull(), isActive: true, firstName: ILike(pattern) },
        { deletedAt: IsNull(), isActive: true, lastName: ILike(pattern) },
        { deletedAt: IsNull(), isActive: true, email: ILike(pattern) },
        { deletedAt: IsNull(), isActive: true, licenseNumber: ILike(pattern) },
      ],
      select: ['id', 'firstName', 'lastName', 'email', 'licenseNumber', 'specializations'],
      take: limit,
      order: { lastName: 'ASC', firstName: 'ASC' },
    });
  }

  async findById(id: string): Promise<Provider> {
    const provider = await this.providerRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!provider) {
      throw new NotFoundException(`Provider ${id} not found`);
    }

    return provider;
  }

  async findByUserId(userId: string): Promise<Provider | null> {
    return this.providerRepository.findOne({
      where: { userId, deletedAt: IsNull() },
    });
  }

  async findActive(page = 1, limit = 20): Promise<PaginatedResponseDto<Provider>> {
    const [data, total] = await this.providerRepository.findAndCount({
      where: { isActive: true, deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { lastName: 'ASC', firstName: 'ASC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async update(id: string, dto: UpdateProviderDto, actorId: string): Promise<Provider> {
    const provider = await this.findById(id);
    const oldValue = structuredClone(provider);

    // Resolve the effective userId — the DTO may update it, or we fall back to the existing one
    const effectiveUserId = dto.userId !== undefined ? dto.userId : provider.userId;

    // Resolve the effective license fields — merge DTO values with existing provider data
    const effectiveLicenseNumber =
      dto.licenseNumber !== undefined ? dto.licenseNumber : provider.licenseNumber;
    const effectiveLicenses = dto.licenses !== undefined ? dto.licenses : provider.licenses;

    await this.validateLicenseForRole(effectiveUserId, effectiveLicenseNumber, effectiveLicenses);

    const updateData = { ...dto };
    if (updateData.email) updateData.email = updateData.email.toLowerCase().trim();
    Object.assign(provider, updateData, { updatedBy: actorId });
    const updated = await this.providerRepository.save(provider);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'provider',
      entityId: id,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const provider = await this.findById(id);
    await this.providerRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'provider',
      entityId: id,
      actorId,
      oldValue: provider,
    });
  }

  // --- Availability ---

  async getAvailability(providerId: string): Promise<ProviderAvailability[]> {
    await this.findById(providerId);
    return this.availabilityRepository.find({
      where: { providerId, deletedAt: IsNull() },
      order: { dayOfWeek: 'ASC', startTime: 'ASC' },
    });
  }

  async setAvailability(
    providerId: string,
    slots: Partial<ProviderAvailability>[],
    actorId: string,
  ): Promise<ProviderAvailability[]> {
    await this.findById(providerId);

    // Remove existing recurring availability
    await this.availabilityRepository.softDelete({
      providerId,
      isRecurring: true,
    });

    // Create new slots
    const entities = slots.map((s) =>
      this.availabilityRepository.create({
        ...s,
        providerId,
        createdBy: actorId,
      }),
    );
    const saved = await this.availabilityRepository.save(entities);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'provider_availability',
      entityId: providerId,
      actorId,
      newValue: { count: saved.length },
    });

    return saved;
  }

  async addBlockedDate(
    providerId: string,
    date: Date,
    reason: string | null,
    actorId: string,
  ): Promise<ProviderAvailability> {
    await this.findById(providerId);

    const blocked = this.availabilityRepository.create({
      providerId,
      specificDate: date,
      startTime: '00:00',
      endTime: '23:59',
      isRecurring: false,
      isBlocked: true,
      reason,
      createdBy: actorId,
    });

    return this.availabilityRepository.save(blocked);
  }

  // --- Individual Availability CRUD ---

  async createAvailability(
    providerId: string,
    dto: CreateProviderAvailabilityDto,
    actorId: string,
  ): Promise<ProviderAvailability> {
    await this.findById(providerId);

    const slot = this.availabilityRepository.create({
      ...dto,
      specificDate: dto.specificDate ? new Date(dto.specificDate) : null,
      providerId,
      createdBy: actorId,
    });
    const saved = await this.availabilityRepository.save(slot);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'provider_availability',
      entityId: saved.id,
      actorId,
      newValue: { providerId, dayOfWeek: dto.dayOfWeek, startTime: dto.startTime },
    });

    return saved;
  }

  async getAvailabilities(providerId: string): Promise<ProviderAvailability[]> {
    await this.findById(providerId);
    return this.availabilityRepository.find({
      where: { providerId, deletedAt: IsNull() },
      order: { dayOfWeek: 'ASC', startTime: 'ASC' },
    });
  }

  async updateAvailability(
    id: string,
    dto: UpdateProviderAvailabilityDto,
    actorId: string,
  ): Promise<ProviderAvailability> {
    const slot = await this.availabilityRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!slot) {
      throw new NotFoundException(`Availability slot ${id} not found`);
    }
    const oldValue = structuredClone(slot);

    const updateData: Partial<ProviderAvailability> = {
      ...dto,
      specificDate: dto.specificDate ? new Date(dto.specificDate) : slot.specificDate,
      updatedBy: actorId,
    };
    Object.assign(slot, updateData);
    const updated = await this.availabilityRepository.save(slot);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'provider_availability',
      entityId: id,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async deleteAvailability(id: string, actorId: string): Promise<void> {
    const slot = await this.availabilityRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!slot) {
      throw new NotFoundException(`Availability slot ${id} not found`);
    }
    await this.availabilityRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'provider_availability',
      entityId: id,
      actorId,
      oldValue: slot,
    });
  }

  // --- Service Assignments ---

  async getServiceAssignments(providerId: string): Promise<ServiceAssignment[]> {
    await this.findById(providerId);
    return this.assignmentRepository.find({
      where: { providerId, deletedAt: IsNull() },
      order: { startDate: 'DESC' },
    });
  }

  async createServiceAssignment(
    dto: CreateServiceAssignmentDto,
    actorId: string,
  ): Promise<ServiceAssignment> {
    const assignment = this.assignmentRepository.create({
      ...dto,
      serviceCodeId: dto.serviceCodeId ?? null,
      isPrimary: dto.isPrimary ?? false,
      endDate: dto.endDate ?? null,
      createdBy: actorId,
    });
    const saved = await this.assignmentRepository.save(assignment);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'service_assignment',
      entityId: saved.id,
      actorId,
      newValue: { providerId: dto.providerId, accountId: dto.accountId },
    });

    return saved;
  }

  async deleteServiceAssignment(id: string, actorId: string): Promise<void> {
    const assignment = await this.assignmentRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!assignment) {
      throw new NotFoundException(`Service assignment ${id} not found`);
    }
    await this.assignmentRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'service_assignment',
      entityId: id,
      actorId,
      oldValue: { providerId: assignment.providerId, accountId: assignment.accountId },
    });
  }

  // --- Available Slots (admin scheduling) ---

  /**
   * Returns available 1-hour time slots for a provider on a given date.
   * Checks the provider's recurring availability + specific-date overrides,
   * excludes blocked dates, and subtracts already-booked sessions.
   */
  async getAvailableSlots(
    providerId: string,
    date: string,
  ): Promise<{
    date: string;
    providerId: string;
    slots: { startTime: string; endTime: string; available: boolean }[];
    message?: string;
  }> {
    await this.findById(providerId);

    const targetDate = new Date(date);
    const dayOfWeek = targetDate.getDay();

    // Get recurring availability for this day + specific-date overrides
    const availability = await this.availabilityRepository.find({
      where: [
        { providerId, dayOfWeek, isRecurring: true, isBlocked: false, deletedAt: IsNull() },
        { providerId, specificDate: targetDate, isBlocked: false, deletedAt: IsNull() },
      ],
    });

    // Check for blocked dates
    const blocked = await this.availabilityRepository.find({
      where: { providerId, specificDate: targetDate, isBlocked: true, deletedAt: IsNull() },
    });

    if (blocked.length > 0) {
      const reason = blocked[0].reason;
      return {
        date,
        providerId,
        slots: [],
        message: reason
          ? `Provider is unavailable: ${reason}`
          : 'Provider is unavailable on this date',
      };
    }

    // Get existing sessions for the date to mark as booked
    const dayStart = new Date(`${date}T00:00:00Z`);
    const dayEnd = new Date(`${date}T23:59:59Z`);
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
          `${date}T${String(h).padStart(2, '0')}:${String(startM).padStart(2, '0')}:00Z`,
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
}
