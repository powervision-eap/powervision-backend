import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, ILike } from 'typeorm';
import { HotlineLog, Employee, Case, Session, Provider } from '@/database/entities';
import { CreateHotlineLogDto, UpdateHotlineLogDto } from './dto';
import { AuditService } from '../audit/audit.service';
import { PaginatedResponseDto } from '@/common/dto';

@Injectable()
export class HotlineService {
  constructor(
    @InjectRepository(HotlineLog)
    private readonly hotlineRepository: Repository<HotlineLog>,
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    @InjectRepository(Case)
    private readonly caseRepository: Repository<Case>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    @InjectRepository(Provider)
    private readonly providerRepository: Repository<Provider>,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateHotlineLogDto, actorId: string): Promise<HotlineLog> {
    const hotlineLog = this.hotlineRepository.create({
      ...dto,
      receivedBy: actorId,
      createdBy: actorId,
    });

    const saved = await this.hotlineRepository.save(hotlineLog);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'hotline_log',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async findAll(page = 1, limit = 20): Promise<PaginatedResponseDto<HotlineLog>> {
    const [data, total] = await this.hotlineRepository.findAndCount({
      where: { deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findById(id: string): Promise<HotlineLog> {
    const hotlineLog = await this.hotlineRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!hotlineLog) {
      throw new NotFoundException(`Hotline log ${id} not found`);
    }

    return hotlineLog;
  }

  async findByAccountId(
    accountId: string,
    page = 1,
    limit = 20,
  ): Promise<PaginatedResponseDto<HotlineLog>> {
    const [data, total] = await this.hotlineRepository.findAndCount({
      where: { accountId, deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async update(id: string, dto: UpdateHotlineLogDto, actorId: string): Promise<HotlineLog> {
    const hotlineLog = await this.findById(id);

    Object.assign(hotlineLog, dto, { updatedBy: actorId });
    const updated = await this.hotlineRepository.save(hotlineLog);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'hotline_log',
      entityId: id,
      actorId,
      oldValue: hotlineLog,
      newValue: updated,
    });

    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const hotlineLog = await this.findById(id);
    await this.hotlineRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'hotline_log',
      entityId: id,
      actorId,
      oldValue: hotlineLog,
    });
  }

  // --- Phase 5: Hotline Portal ---

  async lookupEmployee(search: string): Promise<Employee[]> {
    return this.employeeRepository.find({
      where: [
        { firstName: ILike(`%${search}%`), deletedAt: IsNull() },
        { lastName: ILike(`%${search}%`), deletedAt: IsNull() },
        { employeeNumber: ILike(`%${search}%`), deletedAt: IsNull() },
        { companyCode: ILike(`%${search}%`), deletedAt: IsNull() },
      ],
      take: 20,
      order: { lastName: 'ASC', firstName: 'ASC' },
    });
  }

  async getCallHistory(
    employeeId: string,
    page = 1,
    limit = 20,
  ): Promise<PaginatedResponseDto<HotlineLog>> {
    const [data, total] = await this.hotlineRepository.findAndCount({
      where: { callerId: employeeId, deletedAt: IsNull() },
      relations: ['case'],
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async quickRegister(
    data: {
      accountId: string;
      firstName: string;
      lastName: string;
      email?: string;
      phone?: string;
      employeeNumber: string;
    },
    actorId: string,
  ): Promise<Employee> {
    const employee = this.employeeRepository.create({
      ...data,
      status: 'active',
      createdBy: actorId,
    });

    const saved = await this.employeeRepository.save(employee);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'employee',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async linkCase(hotlineLogId: string, caseId: string, actorId: string): Promise<HotlineLog> {
    const hotlineLog = await this.findById(hotlineLogId);

    // Verify case exists
    const caseEntity = await this.caseRepository.findOne({
      where: { id: caseId, deletedAt: IsNull() },
    });
    if (!caseEntity) {
      throw new NotFoundException(`Case ${caseId} not found`);
    }

    hotlineLog.caseId = caseId;
    hotlineLog.updatedBy = actorId;
    const updated = await this.hotlineRepository.save(hotlineLog);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'hotline_log',
      entityId: hotlineLogId,
      actorId,
      newValue: { caseId },
    });

    return updated;
  }

  async bookSession(
    hotlineLogId: string,
    data: { caseId: string; providerId: string; scheduledAt: string; sessionType?: string },
    actorId: string,
  ): Promise<Session> {
    const hotlineLog = await this.findById(hotlineLogId);

    // Verify provider exists
    const provider = await this.providerRepository.findOne({
      where: { id: data.providerId, deletedAt: IsNull() },
    });
    if (!provider) {
      throw new NotFoundException(`Provider ${data.providerId} not found`);
    }

    // Get next session number for this case
    const lastSession = await this.sessionRepository.findOne({
      where: { caseId: data.caseId, deletedAt: IsNull() },
      order: { sessionNumber: 'DESC' },
    });
    const sessionNumber = (lastSession?.sessionNumber || 0) + 1;

    const session = this.sessionRepository.create({
      caseId: data.caseId,
      providerId: data.providerId,
      sessionNumber,
      scheduledAt: new Date(data.scheduledAt),
      sessionType: data.sessionType || null,
      status: 'scheduled',
      createdBy: actorId,
    });

    const saved = await this.sessionRepository.save(session);

    // Link hotline log to case if not already linked
    if (!hotlineLog.caseId) {
      hotlineLog.caseId = data.caseId;
      hotlineLog.updatedBy = actorId;
      await this.hotlineRepository.save(hotlineLog);
    }

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'session',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async getLateLogs(page = 1, limit = 20): Promise<PaginatedResponseDto<HotlineLog>> {
    const [data, total] = await this.hotlineRepository.findAndCount({
      where: { isLateLog: true, deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }
}
