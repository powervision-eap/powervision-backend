import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SurveysService } from './surveys.service';
import { AuditService } from '../audit/audit.service';
import { SatisfactionSurvey, Session } from '@/database/entities';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createSession } from '../../../test/utils/fixtures';

describe('SurveysService', () => {
  let service: SurveysService;
  let surveyRepository: ReturnType<typeof createMockRepository>;
  let sessionRepository: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    surveyRepository = createMockRepository();
    sessionRepository = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SurveysService,
        {
          provide: getRepositoryToken(SatisfactionSurvey),
          useValue: surveyRepository,
        },
        {
          provide: getRepositoryToken(Session),
          useValue: sessionRepository,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
      ],
    }).compile();

    service = module.get<SurveysService>(SurveysService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('submit', () => {
    const employeeId = 'employee-uuid';
    const submitSurveyDto = {
      sessionId: 'session-uuid',
      overallRating: 5,
      counselorRating: 5,
      comments: 'Great service!',
    };

    const mockSession = createSession({
      id: 'session-uuid',
      case: {
        id: 'case-uuid',
        employeeId: 'employee-uuid',
      },
    });

    it('should successfully submit survey', async () => {
      sessionRepository.findOne.mockResolvedValue(mockSession);
      surveyRepository.findOne.mockResolvedValue(null);
      const savedSurvey = {
        id: 'survey-uuid',
        sessionId: submitSurveyDto.sessionId,
        employeeId,
        overallRating: submitSurveyDto.overallRating,
        counselorRating: submitSurveyDto.counselorRating,
        comments: submitSurveyDto.comments,
        isAnonymous: false,
        createdAt: new Date(),
      };
      surveyRepository.create.mockReturnValue(savedSurvey);
      surveyRepository.save.mockResolvedValue(savedSurvey);

      const result = await service.submit(employeeId, submitSurveyDto);

      expect(sessionRepository.findOne).toHaveBeenCalled();
      expect(surveyRepository.findOne).toHaveBeenCalled();
      expect(surveyRepository.create).toHaveBeenCalledWith({
        sessionId: submitSurveyDto.sessionId,
        employeeId,
        overallRating: submitSurveyDto.overallRating,
        counselorRating: submitSurveyDto.counselorRating,
        comments: submitSurveyDto.comments,
        isAnonymous: false,
        createdBy: employeeId,
      });
      expect(surveyRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'satisfaction_survey',
        entityId: savedSurvey.id,
        actorId: employeeId,
        newValue: {
          sessionId: submitSurveyDto.sessionId,
          overallRating: submitSurveyDto.overallRating,
        },
      });
      expect(result).toEqual(savedSurvey);
    });

    it('should submit survey without optional fields (counselorRating, comments, isAnonymous)', async () => {
      const dto = {
        sessionId: 'session-uuid',
        overallRating: 4,
      };

      sessionRepository.findOne.mockResolvedValue(mockSession);
      surveyRepository.findOne.mockResolvedValue(null);
      const savedSurvey = {
        id: 'survey-uuid',
        sessionId: dto.sessionId,
        employeeId,
        overallRating: 4,
        counselorRating: null,
        comments: null,
        isAnonymous: false,
        createdAt: new Date(),
      };
      surveyRepository.create.mockReturnValue(savedSurvey);
      surveyRepository.save.mockResolvedValue(savedSurvey);

      const result = await service.submit(employeeId, dto);

      expect(surveyRepository.create).toHaveBeenCalledWith({
        sessionId: dto.sessionId,
        employeeId,
        overallRating: 4,
        counselorRating: null,
        comments: null,
        isAnonymous: false,
        createdBy: employeeId,
      });
      expect(result.counselorRating).toBeNull();
    });

    it('should throw NotFoundException if session does not exist', async () => {
      sessionRepository.findOne.mockResolvedValue(null);

      await expect(service.submit(employeeId, submitSurveyDto)).rejects.toThrow(
        new NotFoundException('Session not found'),
      );
    });

    it('should throw NotFoundException if session does not belong to employee', async () => {
      const unauthorizedSession = createSession({
        id: 'session-uuid',
        case: {
          id: 'case-uuid',
          employeeId: 'different-employee-uuid',
        },
      });
      sessionRepository.findOne.mockResolvedValue(unauthorizedSession);

      await expect(service.submit(employeeId, submitSurveyDto)).rejects.toThrow(
        new NotFoundException('Session not found'),
      );
    });

    it('should throw ConflictException if survey already exists for session', async () => {
      sessionRepository.findOne.mockResolvedValue(mockSession);
      const existingSurvey = {
        id: 'existing-survey-uuid',
        sessionId: 'session-uuid',
      };
      surveyRepository.findOne.mockResolvedValue(existingSurvey);

      await expect(service.submit(employeeId, submitSurveyDto)).rejects.toThrow(
        new ConflictException('Survey already submitted for this session'),
      );
    });
  });

  describe('getPendingSurveys', () => {
    const employeeId = 'employee-uuid';

    it('should return pending surveys for employee', async () => {
      const mockPendingSessions = [
        {
          id: 'session-1',
          completedAt: new Date(),
          status: 'completed',
          case: { id: 'case-1', employeeId },
          provider: { id: 'provider-1' },
        },
        {
          id: 'session-2',
          completedAt: new Date(),
          status: 'completed',
          case: { id: 'case-2', employeeId },
          provider: { id: 'provider-2' },
        },
      ];

      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockPendingSessions),
      };
      sessionRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getPendingSurveys(employeeId);

      expect(sessionRepository.createQueryBuilder).toHaveBeenCalledWith('session');
      expect(queryBuilder.innerJoinAndSelect).toHaveBeenCalledWith('session.case', 'c');
      expect(queryBuilder.innerJoinAndSelect).toHaveBeenCalledWith('session.provider', 'provider');
      expect(queryBuilder.leftJoin).toHaveBeenCalledWith(
        'satisfaction_surveys',
        'survey',
        expect.any(String),
        { employeeId },
      );
      expect(queryBuilder.where).toHaveBeenCalledWith('c.employee_id = :employeeId', {
        employeeId,
      });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('session.status = :status', {
        status: 'completed',
      });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('session.deleted_at IS NULL');
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('survey.id IS NULL');
      expect(queryBuilder.orderBy).toHaveBeenCalledWith('session.completed_at', 'DESC');
      expect(result).toEqual(mockPendingSessions);
    });

    it('should return empty array if no pending surveys', async () => {
      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      sessionRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getPendingSurveys(employeeId);

      expect(result).toEqual([]);
    });
  });

  describe('getBySession', () => {
    const sessionId = 'session-uuid';

    it('should return survey for session', async () => {
      const mockSurvey = {
        id: 'survey-uuid',
        sessionId,
        overallRating: 5,
        comments: 'Great!',
      };
      surveyRepository.findOne.mockResolvedValue(mockSurvey);

      const result = await service.getBySession(sessionId);

      expect(surveyRepository.findOne).toHaveBeenCalled();
      expect(result).toEqual(mockSurvey);
    });

    it('should return null if no survey found', async () => {
      surveyRepository.findOne.mockResolvedValue(null);

      const result = await service.getBySession(sessionId);

      expect(result).toBeNull();
    });
  });

  describe('getResults', () => {
    it('should return survey results with accountId filter', async () => {
      const filters = { accountId: 'account-uuid' };
      const mockSurveys = [
        {
          id: 'survey-1',
          overallRating: 5,
          counselorRating: 5,
          comments: 'Great!',
        },
        {
          id: 'survey-2',
          overallRating: 4,
          counselorRating: 4,
          comments: 'Good',
        },
      ];

      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSurveys),
      };
      surveyRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getResults(filters);

      expect(surveyRepository.createQueryBuilder).toHaveBeenCalledWith('survey');
      expect(queryBuilder.innerJoinAndSelect).toHaveBeenCalledWith('survey.session', 'session');
      expect(queryBuilder.innerJoin).toHaveBeenCalledWith('cases', 'c', 'session.case_id = c.id');
      expect(queryBuilder.where).toHaveBeenCalledWith('survey.deleted_at IS NULL');
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('c.account_id = :accountId', {
        accountId: filters.accountId,
      });
      expect(queryBuilder.orderBy).toHaveBeenCalledWith('survey.created_at', 'DESC');
      expect(result).toEqual({
        total: 2,
        averageOverallRating: 4.5,
        averageCounselorRating: 4.5,
        surveys: mockSurveys,
      });
    });

    it('should return survey results with providerId filter', async () => {
      const filters = { providerId: 'provider-uuid' };
      const mockSurveys = [
        {
          id: 'survey-1',
          overallRating: 5,
          counselorRating: null,
        },
      ];

      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSurveys),
      };
      surveyRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getResults(filters);

      expect(queryBuilder.andWhere).toHaveBeenCalledWith('session.provider_id = :providerId', {
        providerId: filters.providerId,
      });
      expect(result).toEqual({
        total: 1,
        averageOverallRating: 5,
        averageCounselorRating: 0,
        surveys: mockSurveys,
      });
    });

    it('should return survey results without filters', async () => {
      const mockSurveys = [
        {
          id: 'survey-1',
          overallRating: 5,
          counselorRating: 5,
        },
      ];

      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSurveys),
      };
      surveyRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getResults({});

      expect(queryBuilder.where).toHaveBeenCalledWith('survey.deleted_at IS NULL');
      expect(result).toEqual({
        total: 1,
        averageOverallRating: 5,
        averageCounselorRating: 5,
        surveys: mockSurveys,
      });
    });

    it('should handle mixed counselorRating values (some null) in average calculation', async () => {
      const mockSurveys = [
        { id: 's-1', overallRating: 5, counselorRating: 4 },
        { id: 's-2', overallRating: 3, counselorRating: null },
        { id: 's-3', overallRating: 4, counselorRating: 5 },
      ];

      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSurveys),
      };
      surveyRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getResults({});

      expect(result.total).toBe(3);
      expect(result.averageOverallRating).toBe(4);
      expect(result.averageCounselorRating).toBe(4.5);
    });

    it('should handle surveys with undefined counselorRating in reduce', async () => {
      // undefined passes !== null filter but triggers ?? 0 in reduce
      const mockSurveys = [
        { id: 's-1', overallRating: 5, counselorRating: undefined },
        { id: 's-2', overallRating: 4, counselorRating: 3 },
      ];

      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSurveys),
      };
      surveyRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getResults({});

      // undefined !== null passes filter, so 2 counselorRatings
      // undefined ?? 0 = 0, 3 ?? 0 = 3, average = 3/2 = 1.5
      expect(result.averageCounselorRating).toBe(1.5);
    });

    it('should return empty results if no surveys found', async () => {
      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      surveyRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getResults({});

      expect(result).toEqual({
        total: 0,
        averageOverallRating: 0,
        averageCounselorRating: 0,
        surveys: [],
      });
    });
  });
});
