import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import {
  AssessmentTemplate,
  AssessmentResponse,
  AccountAssessmentConfig,
} from '@/database/entities';
import { SubmitAssessmentDto, StartAssessmentDto, SaveProgressDto } from './dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AssessmentsService {
  constructor(
    @InjectRepository(AssessmentTemplate)
    private readonly templateRepository: Repository<AssessmentTemplate>,
    @InjectRepository(AssessmentResponse)
    private readonly responseRepository: Repository<AssessmentResponse>,
    @InjectRepository(AccountAssessmentConfig)
    private readonly configRepository: Repository<AccountAssessmentConfig>,
    private readonly auditService: AuditService,
  ) {}

  // --- Templates ---

  async getTemplates(): Promise<AssessmentTemplate[]> {
    return this.templateRepository.find({
      where: { isActive: true, deletedAt: IsNull() },
      order: { code: 'ASC' },
    });
  }

  async getTemplateById(id: string): Promise<AssessmentTemplate> {
    const template = await this.templateRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!template) {
      throw new NotFoundException(`Screening template ${id} not found`);
    }
    return template;
  }

  // --- Draft Workflow ---

  async startAssessment(dto: StartAssessmentDto, actorId: string): Promise<AssessmentResponse> {
    await this.getTemplateById(dto.templateId);

    const response = this.responseRepository.create({
      templateId: dto.templateId,
      employeeId: dto.employeeId,
      caseId: dto.caseId || null,
      status: 'draft',
      answers: [],
      totalScore: null,
      riskLevel: null,
      resultLabel: null,
      completedAt: null,
      createdBy: actorId,
    });

    const saved = await this.responseRepository.save(response);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'assessment_response',
      entityId: saved.id,
      actorId,
      newValue: { templateId: dto.templateId, status: 'draft' },
    });

    return saved;
  }

  async saveProgress(
    id: string,
    dto: SaveProgressDto,
    actorId: string,
  ): Promise<AssessmentResponse> {
    const response = await this.responseRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!response) {
      throw new NotFoundException(`Screening response ${id} not found`);
    }

    if (response.status === 'completed') {
      throw new BadRequestException('Cannot update a completed screening');
    }

    const oldAnswers = [...response.answers]; // capture before reassignment below

    response.answers = dto.answers;
    response.updatedBy = actorId;

    const saved = await this.responseRepository.save(response);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'assessment_response',
      entityId: id,
      actorId,
      oldValue: { answers: oldAnswers },
      newValue: { answers: dto.answers },
    });

    return saved;
  }

  async getInProgress(employeeId: string, type: string): Promise<AssessmentResponse | null> {
    const template = await this.templateRepository.findOne({
      where: { code: type.toUpperCase(), isActive: true, deletedAt: IsNull() },
    });

    if (!template) {
      return null;
    }

    return this.responseRepository.findOne({
      where: {
        employeeId,
        templateId: template.id,
        status: 'draft' as const,
        deletedAt: IsNull(),
      },
      relations: ['template'],
      order: { createdAt: 'DESC' },
    });
  }

  async cancelDraft(id: string, actorId: string): Promise<void> {
    const response = await this.responseRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!response) {
      throw new NotFoundException(`Screening response ${id} not found`);
    }

    if (response.status === 'completed') {
      throw new BadRequestException('Cannot cancel a completed screening');
    }

    await this.responseRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'assessment_response',
      entityId: id,
      actorId,
      oldValue: { templateId: response.templateId, status: 'draft' },
    });
  }

  // --- Submit & Score ---

  async submit(dto: SubmitAssessmentDto, actorId: string): Promise<AssessmentResponse> {
    const template = await this.getTemplateById(dto.templateId);

    // Score the screening
    const totalScore = dto.answers.reduce((sum, a) => sum + a.value, 0);
    const { label, riskLevel } = this.scoreResult(template.scoringRules, totalScore);

    const response = this.responseRepository.create({
      templateId: dto.templateId,
      employeeId: dto.employeeId,
      caseId: dto.caseId || null,
      status: 'completed',
      answers: dto.answers,
      totalScore,
      riskLevel,
      resultLabel: label,
      completedAt: new Date(),
      createdBy: actorId,
    });

    const saved = await this.responseRepository.save(response);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'assessment_response',
      entityId: saved.id,
      actorId,
      newValue: { templateId: dto.templateId, totalScore, riskLevel },
    });

    return saved;
  }

  private scoreResult(
    scoringRules: { ranges: { min: number; max: number; label: string; riskLevel: string }[] },
    totalScore: number,
  ): { label: string; riskLevel: string } {
    for (const range of scoringRules.ranges) {
      if (totalScore >= range.min && totalScore <= range.max) {
        return { label: range.label, riskLevel: range.riskLevel };
      }
    }
    return { label: 'Unknown', riskLevel: 'low' };
  }

  // --- Results ---

  async getResultById(id: string): Promise<AssessmentResponse> {
    const response = await this.responseRepository.findOne({
      where: { id, status: 'completed' as const, deletedAt: IsNull() },
      relations: ['template'],
    });

    if (!response) {
      throw new NotFoundException(`Screening result ${id} not found`);
    }

    return response;
  }

  async getHistory(employeeId: string): Promise<AssessmentResponse[]> {
    return this.responseRepository.find({
      where: { employeeId, status: 'completed' as const, deletedAt: IsNull() },
      relations: ['template'],
      order: { completedAt: 'DESC' },
    });
  }

  async getResults(employeeId: string): Promise<AssessmentResponse[]> {
    return this.responseRepository.find({
      where: { employeeId, deletedAt: IsNull() },
      relations: ['template'],
      order: { completedAt: 'DESC' },
    });
  }

  async getResultsByCaseId(caseId: string): Promise<AssessmentResponse[]> {
    return this.responseRepository.find({
      where: { caseId, deletedAt: IsNull() },
      relations: ['template'],
      order: { completedAt: 'DESC' },
    });
  }

  // --- Account Config ---

  async getAccountConfig(accountId: string): Promise<AccountAssessmentConfig[]> {
    return this.configRepository.find({
      where: { accountId, deletedAt: IsNull() },
      relations: ['template'],
    });
  }

  async setAccountConfig(
    accountId: string,
    configs: { templateId: string; isEnabled: boolean; isMandatory: boolean; frequency: string }[],
    actorId: string,
  ): Promise<AccountAssessmentConfig[]> {
    // Remove existing configs for this account
    await this.configRepository.softDelete({ accountId });

    // Create new configs
    const entities = configs.map((c) =>
      this.configRepository.create({
        accountId,
        ...c,
        createdBy: actorId,
      }),
    );

    const saved = await this.configRepository.save(entities);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'account_assessment_config',
      entityId: accountId,
      actorId,
      newValue: { count: saved.length },
    });

    return saved;
  }
}
