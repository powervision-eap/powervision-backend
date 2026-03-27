import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { SatisfactionSurvey, Session } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { SubmitSurveyDto, UpdateSurveyDto } from './dto';

@Injectable()
export class SurveysService {
  constructor(
    @InjectRepository(SatisfactionSurvey)
    private readonly surveyRepository: Repository<SatisfactionSurvey>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    private readonly auditService: AuditService,
  ) {}

  async submit(employeeId: string, dto: SubmitSurveyDto) {
    // Verify session exists and is completed
    const session = await this.sessionRepository.findOne({
      where: { id: dto.sessionId, deletedAt: IsNull() },
      relations: ['case'],
    });
    if (!session) {
      throw new NotFoundException('Session not found');
    }
    if (session.case.employeeId !== employeeId) {
      throw new NotFoundException('Session not found');
    }

    // Check for existing survey
    const existing = await this.surveyRepository.findOne({
      where: { sessionId: dto.sessionId, employeeId, deletedAt: IsNull() },
    });
    if (existing) {
      throw new ConflictException('Survey already submitted for this session');
    }

    const survey = this.surveyRepository.create({
      sessionId: dto.sessionId,
      employeeId,
      overallRating: dto.overallRating,
      counselorRating: dto.counselorRating ?? null,
      comments: dto.comments ?? null,
      isAnonymous: dto.isAnonymous ?? false,
      createdBy: employeeId,
    });

    const saved = await this.surveyRepository.save(survey);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'satisfaction_survey',
      entityId: saved.id,
      actorId: employeeId,
      newValue: { sessionId: dto.sessionId, overallRating: dto.overallRating },
    });

    return saved;
  }

  async updateSurvey(surveyId: string, employeeId: string, dto: UpdateSurveyDto) {
    const survey = await this.surveyRepository.findOne({
      where: { id: surveyId, deletedAt: IsNull() },
    });
    if (!survey) {
      throw new NotFoundException('Survey not found');
    }
    if (survey.employeeId !== employeeId) {
      throw new ForbiddenException("Cannot edit another employee's survey");
    }

    const previousSurvey = { ...survey };

    if (dto.overallRating !== undefined) survey.overallRating = dto.overallRating;
    if (dto.counselorRating !== undefined) survey.counselorRating = dto.counselorRating;
    if (dto.comments !== undefined) survey.comments = dto.comments;
    if (dto.isAnonymous !== undefined) survey.isAnonymous = dto.isAnonymous;

    const saved = await this.surveyRepository.save(survey);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'satisfaction_survey',
      entityId: saved.id,
      actorId: employeeId,
      oldValue: {
        overallRating: previousSurvey.overallRating,
        counselorRating: previousSurvey.counselorRating,
      },
      newValue: { overallRating: saved.overallRating, counselorRating: saved.counselorRating },
    });

    return saved;
  }

  async getPendingSurveys(employeeId: string) {
    // Find completed sessions without a survey
    const sessions = await this.sessionRepository
      .createQueryBuilder('session')
      .innerJoinAndSelect('session.case', 'c')
      .innerJoinAndSelect('session.provider', 'provider')
      .leftJoin(
        'satisfaction_surveys',
        'survey',
        'survey.session_id = session.id AND survey.employee_id = :employeeId AND survey.deleted_at IS NULL',
        { employeeId },
      )
      .where('c.employee_id = :employeeId', { employeeId })
      .andWhere('session.status = :status', { status: 'completed' })
      .andWhere('session.deleted_at IS NULL')
      .andWhere('survey.id IS NULL')
      .orderBy('session.completed_at', 'DESC')
      .getMany();

    return sessions;
  }

  async getBySession(sessionId: string) {
    return this.surveyRepository.findOne({
      where: { sessionId, deletedAt: IsNull() },
    });
  }

  // Admin: View survey results for an account or provider
  async getResults(filters: { accountId?: string; providerId?: string }) {
    const qb = this.surveyRepository
      .createQueryBuilder('survey')
      .innerJoinAndSelect('survey.session', 'session')
      .innerJoin('cases', 'c', 'session.case_id = c.id')
      .where('survey.deleted_at IS NULL');

    if (filters.accountId) {
      qb.andWhere('c.account_id = :accountId', { accountId: filters.accountId });
    }
    if (filters.providerId) {
      qb.andWhere('session.provider_id = :providerId', { providerId: filters.providerId });
    }

    const surveys = await qb.orderBy('survey.created_at', 'DESC').getMany();

    // Calculate averages
    const total = surveys.length;
    const avgOverall = total > 0 ? surveys.reduce((sum, s) => sum + s.overallRating, 0) / total : 0;
    const counselorRatings = surveys.filter((s) => s.counselorRating !== null);
    const avgCounselor =
      counselorRatings.length > 0
        ? counselorRatings.reduce((sum, s) => sum + (s.counselorRating ?? 0), 0) /
          counselorRatings.length
        : 0;

    return {
      total,
      averageOverallRating: Math.round(avgOverall * 100) / 100,
      averageCounselorRating: Math.round(avgCounselor * 100) / 100,
      surveys,
    };
  }
}
