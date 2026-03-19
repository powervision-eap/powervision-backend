import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { CriticalCase, RiskFactor, SafetyPlan } from '@/database/entities';
import {
  CreateCriticalCaseDto,
  UpdateCriticalCaseDto,
  CreateRiskFactorDto,
  CreateSafetyPlanDto,
} from './dto';
import { AuditService } from '../audit/audit.service';
import { PaginatedResponseDto } from '@/common/dto';

@Injectable()
export class CriticalCasesService {
  constructor(
    @InjectRepository(CriticalCase)
    private readonly criticalCaseRepository: Repository<CriticalCase>,
    @InjectRepository(RiskFactor)
    private readonly riskFactorRepository: Repository<RiskFactor>,
    @InjectRepository(SafetyPlan)
    private readonly safetyPlanRepository: Repository<SafetyPlan>,
    @InjectQueue('email')
    private readonly emailQueue: Queue,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateCriticalCaseDto, actorId: string): Promise<CriticalCase> {
    const criticalCase = this.criticalCaseRepository.create({
      ...dto,
      assessedBy: actorId,
      createdBy: actorId,
    });

    const saved = await this.criticalCaseRepository.save(criticalCase);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'critical_case',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async findAll(page = 1, limit = 20): Promise<PaginatedResponseDto<CriticalCase>> {
    const [data, total] = await this.criticalCaseRepository.findAndCount({
      where: { deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findById(id: string): Promise<CriticalCase> {
    const criticalCase = await this.criticalCaseRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!criticalCase) {
      throw new NotFoundException(`Critical case ${id} not found`);
    }

    return criticalCase;
  }

  async findByCaseId(caseId: string): Promise<CriticalCase[]> {
    return this.criticalCaseRepository.find({
      where: { caseId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
  }

  async findByRiskLevel(
    riskLevel: string,
    page = 1,
    limit = 20,
  ): Promise<PaginatedResponseDto<CriticalCase>> {
    const [data, total] = await this.criticalCaseRepository.findAndCount({
      where: { riskLevel, deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async update(id: string, dto: UpdateCriticalCaseDto, actorId: string): Promise<CriticalCase> {
    const criticalCase = await this.findById(id);

    Object.assign(criticalCase, dto, { updatedBy: actorId });
    const updated = await this.criticalCaseRepository.save(criticalCase);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'critical_case',
      entityId: id,
      actorId,
      oldValue: criticalCase,
      newValue: updated,
    });

    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const criticalCase = await this.findById(id);
    await this.criticalCaseRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'critical_case',
      entityId: id,
      actorId,
      oldValue: criticalCase,
    });
  }

  // --- Phase 7: Risk Factors ---

  async getRiskFactors(criticalCaseId: string): Promise<RiskFactor[]> {
    await this.findById(criticalCaseId);
    return this.riskFactorRepository.find({
      where: { criticalCaseId, deletedAt: IsNull() },
      order: { type: 'ASC', createdAt: 'ASC' },
    });
  }

  async addRiskFactor(
    criticalCaseId: string,
    dto: CreateRiskFactorDto,
    actorId: string,
  ): Promise<RiskFactor> {
    await this.findById(criticalCaseId);

    const factor = this.riskFactorRepository.create({
      criticalCaseId,
      ...dto,
      createdBy: actorId,
    });

    const saved = await this.riskFactorRepository.save(factor);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'risk_factor',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  // --- Safety Plan ---

  async getSafetyPlan(criticalCaseId: string): Promise<SafetyPlan | null> {
    await this.findById(criticalCaseId);
    return this.safetyPlanRepository.findOne({
      where: { criticalCaseId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
  }

  async createSafetyPlan(
    criticalCaseId: string,
    dto: CreateSafetyPlanDto,
    actorId: string,
  ): Promise<SafetyPlan> {
    await this.findById(criticalCaseId);

    const plan = this.safetyPlanRepository.create({
      criticalCaseId,
      ...dto,
      reviewDate: dto.reviewDate ? new Date(dto.reviewDate) : null,
      agreedAt: dto.agreedByEmployee ? new Date() : null,
      createdBy: actorId,
    });

    const saved = await this.safetyPlanRepository.save(plan);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'safety_plan',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  // --- Notification ---

  async notify(id: string, recipients: string[], actorId: string): Promise<{ notifiedAt: Date }> {
    const criticalCase = await this.findById(id);

    // Queue notification email
    await this.emailQueue.add('critical-case-notification', {
      criticalCaseId: id,
      recipients,
      riskLevel: criticalCase.riskLevel,
      riskType: criticalCase.riskType,
    });

    criticalCase.notifiedAt = new Date();
    criticalCase.updatedBy = actorId;
    await this.criticalCaseRepository.save(criticalCase);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'critical_case',
      entityId: id,
      actorId,
      newValue: { notifiedAt: criticalCase.notifiedAt, recipients },
    });

    return { notifiedAt: criticalCase.notifiedAt };
  }

  // --- Review ---

  async review(id: string, resolutionNotes: string | null, actorId: string): Promise<CriticalCase> {
    const criticalCase = await this.findById(id);

    criticalCase.reviewedBy = actorId;
    criticalCase.reviewedAt = new Date();
    if (resolutionNotes) {
      criticalCase.resolutionNotes = resolutionNotes;
    }
    criticalCase.updatedBy = actorId;

    const updated = await this.criticalCaseRepository.save(criticalCase);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'critical_case',
      entityId: id,
      actorId,
      newValue: { reviewedBy: actorId, reviewedAt: updated.reviewedAt },
    });

    return updated;
  }

  // --- Resolve ---

  async resolve(id: string, resolutionNotes: string, actorId: string): Promise<CriticalCase> {
    const criticalCase = await this.findById(id);

    criticalCase.status = 'resolved';
    criticalCase.resolutionNotes = resolutionNotes;
    criticalCase.resolvedAt = new Date();
    criticalCase.updatedBy = actorId;

    const updated = await this.criticalCaseRepository.save(criticalCase);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'critical_case',
      entityId: id,
      actorId,
      newValue: { status: 'resolved', resolvedAt: updated.resolvedAt },
    });

    return updated;
  }

  // --- Dashboard ---

  async getDashboard(): Promise<{
    byRiskLevel: Record<string, number>;
    byStatus: Record<string, number>;
    total: number;
    activeCount: number;
  }> {
    const all = await this.criticalCaseRepository.find({
      where: { deletedAt: IsNull() },
      select: ['riskLevel', 'status'],
    });

    const byRiskLevel: Record<string, number> = {};
    const byStatus: Record<string, number> = {};

    for (const cc of all) {
      byRiskLevel[cc.riskLevel] = (byRiskLevel[cc.riskLevel] || 0) + 1;
      byStatus[cc.status] = (byStatus[cc.status] || 0) + 1;
    }

    return {
      byRiskLevel,
      byStatus,
      total: all.length,
      activeCount: all.filter((cc) => cc.status === 'active').length,
    };
  }
}
