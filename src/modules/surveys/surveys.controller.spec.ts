import { Test, TestingModule } from '@nestjs/testing';
import { SurveysController } from './surveys.controller';
import { SurveysService } from './surveys.service';
import { SubmitSurveyDto } from './dto';
import { PermissionGuard } from '@/common/guards';

describe('SurveysController', () => {
  let controller: SurveysController;
  let service: jest.Mocked<SurveysService>;

  const mockSurvey = {
    id: 'survey-uuid',
    employeeId: 'employee-uuid',
    employee: null,
    sessionId: 'session-uuid',
    session: null,
    overallRating: 5,
    counselorRating: 5,
    comments: 'Great experience',
    isAnonymous: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: null,
    updatedBy: null,
    deletedAt: null,
  } as any;

  const mockPendingSession = {
    id: 'session-uuid',
    caseId: 'case-uuid',
    case: null,
    providerId: 'provider-uuid',
    provider: null,
    sessionNumber: 1,
    scheduledAt: new Date(),
    completedAt: null,
    duration: null,
    notes: null,
    status: 'completed',
    type: 'counseling',
    location: 'online',
    meetingUrl: null,
    providerNotes: null,
    employeePresent: true,
    followUpRequired: false,
    nextSessionScheduled: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: null,
    updatedBy: null,
    deletedAt: null,
  } as any;

  const mockSurveyResults = {
    total: 100,
    averageOverallRating: 4.5,
    averageCounselorRating: 4.7,
    surveys: [mockSurvey],
  } as any;

  beforeEach(async () => {
    const mockService = {
      submit: jest.fn(),
      getPendingSurveys: jest.fn(),
      getResults: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SurveysController],
      providers: [{ provide: SurveysService, useValue: mockService }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<SurveysController>(SurveysController);
    service = module.get(SurveysService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('submit', () => {
    it('should submit a post-session satisfaction survey', async () => {
      const dto: SubmitSurveyDto = {
        sessionId: 'session-uuid',
        overallRating: 5,
        counselorRating: 5,
        comments: 'Great experience',
        isAnonymous: false,
      };

      service.submit.mockResolvedValue(mockSurvey);

      const result = await controller.submit('employee-uuid', dto);

      expect(result).toEqual(mockSurvey);
      expect(service.submit).toHaveBeenCalledWith('employee-uuid', dto);
    });
  });

  describe('getPending', () => {
    it('should return completed sessions without a survey', async () => {
      const sessions = [mockPendingSession];
      service.getPendingSurveys.mockResolvedValue(sessions);

      const result = await controller.getPending('employee-uuid');

      expect(result).toEqual(sessions);
      expect(service.getPendingSurveys).toHaveBeenCalledWith('employee-uuid');
    });
  });

  describe('getResults', () => {
    it('should return survey results without filters', async () => {
      service.getResults.mockResolvedValue(mockSurveyResults);

      const result = await controller.getResults(undefined, undefined);

      expect(result).toEqual(mockSurveyResults);
      expect(service.getResults).toHaveBeenCalledWith({
        accountId: undefined,
        providerId: undefined,
      });
    });

    it('should return survey results filtered by account', async () => {
      service.getResults.mockResolvedValue(mockSurveyResults);

      const result = await controller.getResults('account-uuid', undefined);

      expect(result).toEqual(mockSurveyResults);
      expect(service.getResults).toHaveBeenCalledWith({
        accountId: 'account-uuid',
        providerId: undefined,
      });
    });

    it('should return survey results filtered by provider', async () => {
      service.getResults.mockResolvedValue(mockSurveyResults);

      const result = await controller.getResults(undefined, 'provider-uuid');

      expect(result).toEqual(mockSurveyResults);
      expect(service.getResults).toHaveBeenCalledWith({
        accountId: undefined,
        providerId: 'provider-uuid',
      });
    });

    it('should return survey results filtered by both account and provider', async () => {
      service.getResults.mockResolvedValue(mockSurveyResults);

      const result = await controller.getResults('account-uuid', 'provider-uuid');

      expect(result).toEqual(mockSurveyResults);
      expect(service.getResults).toHaveBeenCalledWith({
        accountId: 'account-uuid',
        providerId: 'provider-uuid',
      });
    });
  });
});
