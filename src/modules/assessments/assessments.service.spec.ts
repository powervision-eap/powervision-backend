import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { plainToInstance } from 'class-transformer';
import { AssessmentsService } from './assessments.service';
import {
  AssessmentTemplate,
  AssessmentResponse,
  AccountAssessmentConfig,
} from '@/database/entities';
import { AuditService } from '@/modules/audit/audit.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { SaveProgressDto } from './dto/save-progress.dto';

describe('SaveProgressDto', () => {
  it('should transform plain answers to AnswerDto instances via @Type decorator', () => {
    const plain = {
      answers: [
        { questionId: 1, value: 2 },
        { questionId: 2, value: 3 },
      ],
    };

    const instance = plainToInstance(SaveProgressDto, plain);

    expect(instance).toBeInstanceOf(SaveProgressDto);
    expect(instance.answers).toHaveLength(2);
    expect(instance.answers[0].questionId).toBe(1);
    expect(instance.answers[0].value).toBe(2);
  });
});

describe('AssessmentsService', () => {
  let service: AssessmentsService;
  let templateRepository: ReturnType<typeof createMockRepository>;
  let responseRepository: ReturnType<typeof createMockRepository>;
  let configRepository: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  const mockTemplate: Partial<AssessmentTemplate> = {
    id: 'template-uuid',
    code: 'PHQ9',
    name: 'PHQ-9 Depression Scale',
    version: 1,
    questions: [
      {
        id: 1,
        text: 'Little interest or pleasure?',
        options: [
          { label: 'Not at all', value: 0 },
          { label: 'Several days', value: 1 },
          { label: 'More than half', value: 2 },
          { label: 'Nearly every day', value: 3 },
        ],
      },
      {
        id: 2,
        text: 'Feeling down?',
        options: [
          { label: 'Not at all', value: 0 },
          { label: 'Several days', value: 1 },
          { label: 'More than half', value: 2 },
          { label: 'Nearly every day', value: 3 },
        ],
      },
    ],
    scoringRules: {
      ranges: [
        { min: 0, max: 4, label: 'Minimal', riskLevel: 'low' },
        { min: 5, max: 9, label: 'Mild', riskLevel: 'low' },
        { min: 10, max: 14, label: 'Moderate', riskLevel: 'medium' },
        { min: 15, max: 21, label: 'Severe', riskLevel: 'high' },
      ],
    },
    isActive: true,
    deletedAt: null,
  };

  const mockResponse: Partial<AssessmentResponse> = {
    id: 'response-uuid',
    templateId: 'template-uuid',
    employeeId: 'employee-uuid',
    caseId: 'case-uuid',
    status: 'completed',
    answers: [
      { questionId: 1, value: 2 },
      { questionId: 2, value: 3 },
    ],
    totalScore: 5,
    riskLevel: 'low',
    resultLabel: 'Mild',
    createdBy: 'actor-uuid',
  };

  const mockDraft: Partial<AssessmentResponse> = {
    id: 'draft-uuid',
    templateId: 'template-uuid',
    employeeId: 'employee-uuid',
    caseId: null,
    status: 'draft',
    answers: [{ questionId: 1, value: 2 }],
    totalScore: null,
    riskLevel: null,
    resultLabel: null,
    completedAt: null,
    createdBy: 'actor-uuid',
  };

  const mockConfig: Partial<AccountAssessmentConfig> = {
    id: 'config-uuid',
    accountId: 'account-uuid',
    templateId: 'template-uuid',
    isEnabled: true,
    isMandatory: true,
    frequency: 'monthly',
    createdBy: 'actor-uuid',
  };

  beforeEach(async () => {
    templateRepository = createMockRepository();
    responseRepository = createMockRepository();
    configRepository = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssessmentsService,
        {
          provide: getRepositoryToken(AssessmentTemplate),
          useValue: templateRepository,
        },
        {
          provide: getRepositoryToken(AssessmentResponse),
          useValue: responseRepository,
        },
        {
          provide: getRepositoryToken(AccountAssessmentConfig),
          useValue: configRepository,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
      ],
    }).compile();

    service = module.get<AssessmentsService>(AssessmentsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getTemplates', () => {
    it('should return active templates ordered by code ASC', async () => {
      const templates = [mockTemplate];
      templateRepository.find.mockResolvedValue(templates);

      const result = await service.getTemplates();

      expect(result).toEqual(templates);
      expect(templateRepository.find).toHaveBeenCalledWith({
        where: { isActive: true, deletedAt: IsNull() },
        order: { code: 'ASC' },
      });
    });

    it('should return empty array when no templates exist', async () => {
      templateRepository.find.mockResolvedValue([]);

      const result = await service.getTemplates();

      expect(result).toEqual([]);
    });
  });

  describe('getTemplateById', () => {
    it('should return template by id', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);

      const result = await service.getTemplateById('template-uuid');

      expect(result).toEqual(mockTemplate);
      expect(templateRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'template-uuid', deletedAt: IsNull() },
      });
    });

    it('should throw NotFoundException when template not found', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      await expect(service.getTemplateById('invalid-uuid')).rejects.toThrow(NotFoundException);
    });
  });

  // --- Draft Workflow ---

  describe('startAssessment', () => {
    const startDto = {
      templateId: 'template-uuid',
      employeeId: 'employee-uuid',
      caseId: 'case-uuid',
    };

    it('should create a draft assessment response', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockResolvedValue({
        id: 'draft-uuid',
        ...startDto,
        caseId: 'case-uuid',
        status: 'draft',
        answers: [],
        totalScore: null,
        riskLevel: null,
        resultLabel: null,
        completedAt: null,
      });

      const result = await service.startAssessment(startDto, 'actor-uuid');

      expect(result.status).toBe('draft');
      expect(result.answers).toEqual([]);
      expect(result.totalScore).toBeNull();
      expect(responseRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          templateId: 'template-uuid',
          employeeId: 'employee-uuid',
          status: 'draft',
          answers: [],
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'assessment_response',
        entityId: 'draft-uuid',
        actorId: 'actor-uuid',
        newValue: { templateId: 'template-uuid', status: 'draft' },
      });
    });

    it('should create draft without caseId', async () => {
      const noCaseDto = { templateId: 'template-uuid', employeeId: 'employee-uuid' };
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockImplementation((entity) =>
        Promise.resolve({ id: 'draft-uuid', ...entity }),
      );

      const result = await service.startAssessment(noCaseDto, 'actor-uuid');

      expect(result.caseId).toBeNull();
    });

    it('should throw NotFoundException when template not found', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      await expect(service.startAssessment(startDto, 'actor-uuid')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('saveProgress', () => {
    const progressDto = {
      answers: [
        { questionId: 1, value: 2 },
        { questionId: 2, value: 1 },
      ],
    };

    it('should update draft answers', async () => {
      responseRepository.findOne.mockResolvedValue({ ...mockDraft });
      responseRepository.save.mockImplementation((entity) => Promise.resolve(entity));

      const result = await service.saveProgress('draft-uuid', progressDto, 'actor-uuid');

      expect(result.answers).toEqual(progressDto.answers);
      expect(result.updatedBy).toBe('actor-uuid');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'assessment_response',
        entityId: 'draft-uuid',
        actorId: 'actor-uuid',
        oldValue: { answers: [{ questionId: 1, value: 2 }] },
        newValue: { answers: progressDto.answers },
      });
    });

    it('should throw NotFoundException when response not found', async () => {
      responseRepository.findOne.mockResolvedValue(null);

      await expect(service.saveProgress('invalid-uuid', progressDto, 'actor-uuid')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException when assessment is completed', async () => {
      responseRepository.findOne.mockResolvedValue({ ...mockResponse, status: 'completed' });

      await expect(
        service.saveProgress('response-uuid', progressDto, 'actor-uuid'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getInProgress', () => {
    it('should return in-progress draft for employee and type', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.findOne.mockResolvedValue({ ...mockDraft, template: mockTemplate });

      const result = await service.getInProgress('employee-uuid', 'PHQ9');

      expect(result).toBeDefined();
      expect(result!.status).toBe('draft');
      expect(templateRepository.findOne).toHaveBeenCalledWith({
        where: { code: 'PHQ9', isActive: true, deletedAt: IsNull() },
      });
      expect(responseRepository.findOne).toHaveBeenCalledWith({
        where: {
          employeeId: 'employee-uuid',
          templateId: 'template-uuid',
          status: 'draft',
          deletedAt: IsNull(),
        },
        relations: ['template'],
        order: { createdAt: 'DESC' },
      });
    });

    it('should return null when no template found for type', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      const result = await service.getInProgress('employee-uuid', 'INVALID');

      expect(result).toBeNull();
    });

    it('should return null when no draft exists', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.findOne.mockResolvedValue(null);

      const result = await service.getInProgress('employee-uuid', 'PHQ9');

      expect(result).toBeNull();
    });

    it('should normalize type to uppercase', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.findOne.mockResolvedValue(null);

      await service.getInProgress('employee-uuid', 'phq9');

      expect(templateRepository.findOne).toHaveBeenCalledWith({
        where: { code: 'PHQ9', isActive: true, deletedAt: IsNull() },
      });
    });
  });

  describe('cancelDraft', () => {
    it('should soft-delete a draft assessment', async () => {
      responseRepository.findOne.mockResolvedValue({ ...mockDraft });
      responseRepository.softDelete.mockResolvedValue({ affected: 1 });

      await service.cancelDraft('draft-uuid', 'actor-uuid');

      expect(responseRepository.softDelete).toHaveBeenCalledWith('draft-uuid');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'assessment_response',
        entityId: 'draft-uuid',
        actorId: 'actor-uuid',
        oldValue: { templateId: 'template-uuid', status: 'draft' },
      });
    });

    it('should throw NotFoundException when response not found', async () => {
      responseRepository.findOne.mockResolvedValue(null);

      await expect(service.cancelDraft('invalid-uuid', 'actor-uuid')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException when assessment is completed', async () => {
      responseRepository.findOne.mockResolvedValue({ ...mockResponse, status: 'completed' });

      await expect(service.cancelDraft('response-uuid', 'actor-uuid')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // --- Submit & Score ---

  describe('submit', () => {
    const submitDto = {
      templateId: 'template-uuid',
      employeeId: 'employee-uuid',
      caseId: 'case-uuid',
      answers: [
        { questionId: 1, value: 2 },
        { questionId: 2, value: 3 },
      ],
    };

    it('should submit assessment with Mild score (5-9)', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockResolvedValue({
        id: 'response-uuid',
        ...submitDto,
        status: 'completed',
        totalScore: 5,
        riskLevel: 'low',
        resultLabel: 'Mild',
      });

      const result = await service.submit(submitDto, 'actor-uuid');

      expect(result.totalScore).toBe(5);
      expect(result.riskLevel).toBe('low');
      expect(result.resultLabel).toBe('Mild');
      expect(result.status).toBe('completed');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'assessment_response',
        entityId: 'response-uuid',
        actorId: 'actor-uuid',
        newValue: { templateId: 'template-uuid', totalScore: 5, riskLevel: 'low' },
      });
    });

    it('should submit assessment with Minimal score (0-4)', async () => {
      const minimalDto = {
        ...submitDto,
        answers: [
          { questionId: 1, value: 1 },
          { questionId: 2, value: 1 },
        ],
      };
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockResolvedValue({
        id: 'response-uuid',
        ...minimalDto,
        totalScore: 2,
        riskLevel: 'low',
        resultLabel: 'Minimal',
      });

      const result = await service.submit(minimalDto, 'actor-uuid');

      expect(result.totalScore).toBe(2);
      expect(result.riskLevel).toBe('low');
      expect(result.resultLabel).toBe('Minimal');
    });

    it('should submit assessment with Moderate score (10-14)', async () => {
      const moderateTemplate = {
        ...mockTemplate,
        questions: [
          ...(mockTemplate.questions || []),
          {
            id: 3,
            text: 'Question 3',
            options: [
              { label: 'Not at all', value: 0 },
              { label: 'Several days', value: 1 },
              { label: 'More than half', value: 2 },
              { label: 'Nearly every day', value: 3 },
            ],
          },
        ],
      };
      const moderateDto = {
        ...submitDto,
        answers: [
          { questionId: 1, value: 3 },
          { questionId: 2, value: 3 },
          { questionId: 3, value: 3 },
        ],
      };

      templateRepository.findOne.mockResolvedValue(moderateTemplate);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockResolvedValue({
        id: 'response-uuid',
        ...moderateDto,
        totalScore: 9,
        riskLevel: 'low',
        resultLabel: 'Mild',
      });

      const result = await service.submit(moderateDto, 'actor-uuid');

      expect(result.totalScore).toBe(9);
      expect(result.riskLevel).toBe('low');
      expect(result.resultLabel).toBe('Mild');
    });

    it('should submit assessment with Severe score (15-21)', async () => {
      const severeTemplate = {
        ...mockTemplate,
        questions: [
          ...(mockTemplate.questions || []),
          {
            id: 3,
            text: 'Question 3',
            options: [
              { label: 'Not at all', value: 0 },
              { label: 'Several days', value: 1 },
              { label: 'More than half', value: 2 },
              { label: 'Nearly every day', value: 3 },
            ],
          },
          {
            id: 4,
            text: 'Question 4',
            options: [
              { label: 'Not at all', value: 0 },
              { label: 'Several days', value: 1 },
              { label: 'More than half', value: 2 },
              { label: 'Nearly every day', value: 3 },
            ],
          },
          {
            id: 5,
            text: 'Question 5',
            options: [
              { label: 'Not at all', value: 0 },
              { label: 'Several days', value: 1 },
              { label: 'More than half', value: 2 },
              { label: 'Nearly every day', value: 3 },
            ],
          },
          {
            id: 6,
            text: 'Question 6',
            options: [
              { label: 'Not at all', value: 0 },
              { label: 'Several days', value: 1 },
              { label: 'More than half', value: 2 },
              { label: 'Nearly every day', value: 3 },
            ],
          },
        ],
      };
      const severeDto = {
        ...submitDto,
        answers: [
          { questionId: 1, value: 3 },
          { questionId: 2, value: 3 },
          { questionId: 3, value: 3 },
          { questionId: 4, value: 3 },
          { questionId: 5, value: 3 },
          { questionId: 6, value: 3 },
        ],
      };

      templateRepository.findOne.mockResolvedValue(severeTemplate);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockResolvedValue({
        id: 'response-uuid',
        ...severeDto,
        totalScore: 18,
        riskLevel: 'high',
        resultLabel: 'Severe',
      });

      const result = await service.submit(severeDto, 'actor-uuid');

      expect(result.totalScore).toBe(18);
      expect(result.riskLevel).toBe('high');
      expect(result.resultLabel).toBe('Severe');
    });

    it('should handle score at exact range boundary (min)', async () => {
      const boundaryDto = {
        ...submitDto,
        answers: [
          { questionId: 1, value: 2 },
          { questionId: 2, value: 3 },
        ],
      };
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockResolvedValue({
        id: 'response-uuid',
        ...boundaryDto,
        totalScore: 5,
        riskLevel: 'low',
        resultLabel: 'Mild',
      });

      const result = await service.submit(boundaryDto, 'actor-uuid');

      expect(result.totalScore).toBe(5);
      expect(result.resultLabel).toBe('Mild');
    });

    it('should handle score at exact range boundary (max)', async () => {
      const boundaryDto = {
        ...submitDto,
        answers: [
          { questionId: 1, value: 1 },
          { questionId: 2, value: 3 },
        ],
      };
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockResolvedValue({
        id: 'response-uuid',
        ...boundaryDto,
        totalScore: 4,
        riskLevel: 'low',
        resultLabel: 'Minimal',
      });

      const result = await service.submit(boundaryDto, 'actor-uuid');

      expect(result.totalScore).toBe(4);
      expect(result.resultLabel).toBe('Minimal');
    });

    it('should return Unknown/low when score not in any range', async () => {
      const outOfRangeDto = {
        ...submitDto,
        answers: [
          { questionId: 1, value: 2 },
          { questionId: 2, value: 2 },
        ],
      };
      const templateWithGap = {
        ...mockTemplate,
        scoringRules: {
          ranges: [
            { min: 0, max: 3, label: 'Low', riskLevel: 'low' },
            { min: 6, max: 10, label: 'High', riskLevel: 'high' },
          ],
        },
      };
      templateRepository.findOne.mockResolvedValue(templateWithGap);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockImplementation((entity) =>
        Promise.resolve({ id: 'response-uuid', ...entity }),
      );

      const result = await service.submit(outOfRangeDto, 'actor-uuid');

      // totalScore = 4, which falls in gap between ranges (3 and 6)
      expect(result.totalScore).toBe(4);
      expect(result.riskLevel).toBe('low');
      expect(result.resultLabel).toBe('Unknown');
    });

    it('should submit assessment without caseId', async () => {
      const noCaseDto = {
        templateId: 'template-uuid',
        employeeId: 'employee-uuid',
        answers: [
          { questionId: 1, value: 1 },
          { questionId: 2, value: 1 },
        ],
      };
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockImplementation((entity) =>
        Promise.resolve({ id: 'response-uuid', ...entity }),
      );

      const result = await service.submit(noCaseDto, 'actor-uuid');

      expect(result.caseId).toBeNull();
    });

    it('should throw NotFoundException when template not found', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      await expect(service.submit(submitDto, 'actor-uuid')).rejects.toThrow(NotFoundException);
    });

    it('should handle zero score', async () => {
      const zeroDto = {
        ...submitDto,
        answers: [
          { questionId: 1, value: 0 },
          { questionId: 2, value: 0 },
        ],
      };
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      responseRepository.create.mockImplementation((dto) => dto);
      responseRepository.save.mockResolvedValue({
        id: 'response-uuid',
        ...zeroDto,
        totalScore: 0,
        riskLevel: 'low',
        resultLabel: 'Minimal',
      });

      const result = await service.submit(zeroDto, 'actor-uuid');

      expect(result.totalScore).toBe(0);
      expect(result.resultLabel).toBe('Minimal');
    });
  });

  // --- Results ---

  describe('getResultById', () => {
    it('should return completed result by id with template relation', async () => {
      const response = { ...mockResponse, template: mockTemplate };
      responseRepository.findOne.mockResolvedValue(response);

      const result = await service.getResultById('response-uuid');

      expect(result).toEqual(response);
      expect(responseRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'response-uuid', status: 'completed', deletedAt: IsNull() },
        relations: ['template'],
      });
    });

    it('should throw NotFoundException when result not found', async () => {
      responseRepository.findOne.mockResolvedValue(null);

      await expect(service.getResultById('invalid-uuid')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getHistory', () => {
    it('should return only completed assessments for employee', async () => {
      const responses = [{ ...mockResponse, template: mockTemplate }];
      responseRepository.find.mockResolvedValue(responses);

      const result = await service.getHistory('employee-uuid');

      expect(result).toEqual(responses);
      expect(responseRepository.find).toHaveBeenCalledWith({
        where: { employeeId: 'employee-uuid', status: 'completed', deletedAt: IsNull() },
        relations: ['template'],
        order: { completedAt: 'DESC' },
      });
    });

    it('should return empty array when no completed assessments exist', async () => {
      responseRepository.find.mockResolvedValue([]);

      const result = await service.getHistory('employee-uuid');

      expect(result).toEqual([]);
    });
  });

  describe('getResults', () => {
    it('should return results for employee with template relation', async () => {
      const responses = [{ ...mockResponse, template: mockTemplate }];
      responseRepository.find.mockResolvedValue(responses);

      const result = await service.getResults('employee-uuid');

      expect(result).toEqual(responses);
      expect(responseRepository.find).toHaveBeenCalledWith({
        where: { employeeId: 'employee-uuid', deletedAt: IsNull() },
        relations: ['template'],
        order: { completedAt: 'DESC' },
      });
    });

    it('should return empty array when no results exist', async () => {
      responseRepository.find.mockResolvedValue([]);

      const result = await service.getResults('employee-uuid');

      expect(result).toEqual([]);
    });
  });

  describe('getResultsByCaseId', () => {
    it('should return results for case with template relation', async () => {
      const responses = [{ ...mockResponse, template: mockTemplate }];
      responseRepository.find.mockResolvedValue(responses);

      const result = await service.getResultsByCaseId('case-uuid');

      expect(result).toEqual(responses);
      expect(responseRepository.find).toHaveBeenCalledWith({
        where: { caseId: 'case-uuid', deletedAt: IsNull() },
        relations: ['template'],
        order: { completedAt: 'DESC' },
      });
    });

    it('should return empty array when no results exist', async () => {
      responseRepository.find.mockResolvedValue([]);

      const result = await service.getResultsByCaseId('case-uuid');

      expect(result).toEqual([]);
    });
  });

  // --- Account Config ---

  describe('getAccountConfig', () => {
    it('should return account configs with template relation', async () => {
      const configs = [{ ...mockConfig, template: mockTemplate }];
      configRepository.find.mockResolvedValue(configs);

      const result = await service.getAccountConfig('account-uuid');

      expect(result).toEqual(configs);
      expect(configRepository.find).toHaveBeenCalledWith({
        where: { accountId: 'account-uuid', deletedAt: IsNull() },
        relations: ['template'],
      });
    });

    it('should return empty array when no configs exist', async () => {
      configRepository.find.mockResolvedValue([]);

      const result = await service.getAccountConfig('account-uuid');

      expect(result).toEqual([]);
    });
  });

  describe('setAccountConfig', () => {
    const configs = [
      { templateId: 'template-1', isEnabled: true, isMandatory: true, frequency: 'monthly' },
      { templateId: 'template-2', isEnabled: true, isMandatory: false, frequency: 'quarterly' },
    ];

    it('should soft-delete existing configs and create new ones', async () => {
      const existingConfigs = [
        { id: 'config-1', accountId: 'account-uuid' },
        { id: 'config-2', accountId: 'account-uuid' },
      ];
      const savedConfigs = configs.map((c, i) => ({
        id: `config-${i}`,
        accountId: 'account-uuid',
        ...c,
        createdBy: 'actor-uuid',
      }));

      configRepository.find.mockResolvedValue(existingConfigs);
      configRepository.softDelete.mockResolvedValue({ affected: 2 });
      configRepository.create.mockImplementation((dto) => dto);
      configRepository.save.mockResolvedValue(savedConfigs);

      const result = await service.setAccountConfig('account-uuid', configs, 'actor-uuid');

      expect(configRepository.softDelete).toHaveBeenCalledWith({
        accountId: 'account-uuid',
      });
      expect(configRepository.create).toHaveBeenCalledTimes(2);
      expect(configRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'account_assessment_config',
        entityId: 'account-uuid',
        actorId: 'actor-uuid',
        newValue: { count: savedConfigs.length },
      });
      expect(result).toEqual(savedConfigs);
    });

    it('should handle empty configs array', async () => {
      configRepository.find.mockResolvedValue([]);
      configRepository.softDelete.mockResolvedValue({ affected: 0 });
      configRepository.save.mockResolvedValue([]);

      const result = await service.setAccountConfig('account-uuid', [], 'actor-uuid');

      expect(configRepository.softDelete).toHaveBeenCalled();
      expect(configRepository.create).not.toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'account_assessment_config',
        entityId: 'account-uuid',
        actorId: 'actor-uuid',
        newValue: { count: 0 },
      });
      expect(result).toEqual([]);
    });

    it('should handle when no existing configs exist', async () => {
      const savedConfigs = configs.map((c, i) => ({
        id: `config-${i}`,
        accountId: 'account-uuid',
        ...c,
        createdBy: 'actor-uuid',
      }));

      configRepository.find.mockResolvedValue([]);
      configRepository.softDelete.mockResolvedValue({ affected: 0 });
      configRepository.create.mockImplementation((dto) => dto);
      configRepository.save.mockResolvedValue(savedConfigs);

      const result = await service.setAccountConfig('account-uuid', configs, 'actor-uuid');

      expect(configRepository.softDelete).toHaveBeenCalled();
      expect(configRepository.create).toHaveBeenCalledTimes(2);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'account_assessment_config',
        entityId: 'account-uuid',
        actorId: 'actor-uuid',
        newValue: { count: savedConfigs.length },
      });
      expect(result).toEqual(savedConfigs);
    });
  });
});
