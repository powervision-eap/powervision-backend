import { Test, TestingModule } from '@nestjs/testing';
import { AssessmentsController } from './assessments.controller';
import { AssessmentsService } from './assessments.service';
import { PermissionGuard } from '@/common/guards';

describe('AssessmentsController', () => {
  let controller: AssessmentsController;
  let service: {
    getTemplates: jest.Mock;
    getTemplateById: jest.Mock;
    startAssessment: jest.Mock;
    saveProgress: jest.Mock;
    getInProgress: jest.Mock;
    cancelDraft: jest.Mock;
    submit: jest.Mock;
    getResultById: jest.Mock;
    getHistory: jest.Mock;
    getResults: jest.Mock;
    getResultsByCaseId: jest.Mock;
    getAccountConfig: jest.Mock;
    setAccountConfig: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      getTemplates: jest.fn(),
      getTemplateById: jest.fn(),
      startAssessment: jest.fn(),
      saveProgress: jest.fn(),
      getInProgress: jest.fn(),
      cancelDraft: jest.fn(),
      submit: jest.fn(),
      getResultById: jest.fn(),
      getHistory: jest.fn(),
      getResults: jest.fn(),
      getResultsByCaseId: jest.fn(),
      getAccountConfig: jest.fn(),
      setAccountConfig: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AssessmentsController],
      providers: [{ provide: AssessmentsService, useValue: service }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AssessmentsController>(AssessmentsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getTemplates', () => {
    it('should return all active assessment templates', async () => {
      const result = [
        { id: 'template-1', name: 'PHQ-9' },
        { id: 'template-2', name: 'GAD-7' },
      ];
      service.getTemplates.mockResolvedValue(result as any);

      expect(await controller.getTemplates()).toEqual(result);
      expect(service.getTemplates).toHaveBeenCalled();
    });
  });

  describe('getTemplateById', () => {
    it('should return assessment template by ID', async () => {
      const id = 'template-uuid';
      const result = { id, name: 'PHQ-9', questions: [] };
      service.getTemplateById.mockResolvedValue(result as any);

      expect(await controller.getTemplateById(id)).toEqual(result);
      expect(service.getTemplateById).toHaveBeenCalledWith(id);
    });
  });

  // --- Draft Workflow ---

  describe('startAssessment', () => {
    it('should start a new assessment draft', async () => {
      const dto = {
        templateId: 'template-uuid',
        employeeId: 'employee-uuid',
        caseId: 'case-uuid',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'response-uuid', status: 'draft', answers: [] };
      service.startAssessment.mockResolvedValue(result as any);

      expect(await controller.startAssessment(dto, actorId)).toEqual(result);
      expect(service.startAssessment).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('saveProgress', () => {
    it('should save draft progress', async () => {
      const id = 'response-uuid';
      const dto = { answers: [{ questionId: 1, value: 2 }] };
      const actorId = 'actor-uuid';
      const result = { id, status: 'draft', answers: dto.answers };
      service.saveProgress.mockResolvedValue(result as any);

      expect(await controller.saveProgress(id, dto, actorId)).toEqual(result);
      expect(service.saveProgress).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('getInProgress', () => {
    it('should check for incomplete assessment of given type', async () => {
      const type = 'PHQ9';
      const employeeId = 'employee-uuid';
      const result = { id: 'response-uuid', status: 'draft' };
      service.getInProgress.mockResolvedValue(result as any);

      expect(await controller.getInProgress(type, employeeId)).toEqual(result);
      expect(service.getInProgress).toHaveBeenCalledWith(employeeId, type);
    });

    it('should return null when no in-progress assessment exists', async () => {
      service.getInProgress.mockResolvedValue(null);

      expect(await controller.getInProgress('PHQ9', 'employee-uuid')).toBeNull();
    });
  });

  describe('cancelDraft', () => {
    it('should cancel a draft assessment', async () => {
      const id = 'response-uuid';
      const actorId = 'actor-uuid';
      service.cancelDraft.mockResolvedValue(undefined);

      await controller.cancelDraft(id, actorId);
      expect(service.cancelDraft).toHaveBeenCalledWith(id, actorId);
    });
  });

  // --- Submit & Score ---

  describe('submit', () => {
    it('should submit and score an assessment', async () => {
      const dto = {
        templateId: 'template-uuid',
        employeeId: 'employee-uuid',
        caseId: 'case-uuid',
        answers: [
          { questionId: 1, value: 2 },
          { questionId: 2, value: 3 },
        ],
      };
      const actorId = 'actor-uuid';
      const result = {
        id: 'result-uuid',
        totalScore: 5,
        interpretation: 'Moderate',
      };
      service.submit.mockResolvedValue(result as any);

      expect(await controller.submit(dto, actorId)).toEqual(result);
      expect(service.submit).toHaveBeenCalledWith(dto, actorId);
    });
  });

  // --- Results ---

  describe('getResultById', () => {
    it('should get a specific assessment result by ID', async () => {
      const id = 'result-uuid';
      const result = { id, totalScore: 10, riskLevel: 'medium' };
      service.getResultById.mockResolvedValue(result as any);

      expect(await controller.getResultById(id)).toEqual(result);
      expect(service.getResultById).toHaveBeenCalledWith(id);
    });
  });

  describe('getHistory', () => {
    it('should get assessment history for current user', async () => {
      const employeeId = 'employee-uuid';
      const result = [
        { id: 'result-1', totalScore: 10 },
        { id: 'result-2', totalScore: 8 },
      ];
      service.getHistory.mockResolvedValue(result as any);

      expect(await controller.getHistory(employeeId)).toEqual(result);
      expect(service.getHistory).toHaveBeenCalledWith(employeeId);
    });
  });

  describe('getResults', () => {
    it('should get assessment results for an employee', async () => {
      const employeeId = 'employee-uuid';
      const result = [
        { id: 'result-1', templateName: 'PHQ-9', totalScore: 10 },
        { id: 'result-2', templateName: 'GAD-7', totalScore: 8 },
      ];
      service.getResults.mockResolvedValue(result as any);

      expect(await controller.getResults(employeeId)).toEqual(result);
      expect(service.getResults).toHaveBeenCalledWith(employeeId);
    });
  });

  describe('getResultsByCaseId', () => {
    it('should get assessment results for a case', async () => {
      const caseId = 'case-uuid';
      const result = [{ id: 'result-1', templateName: 'PHQ-9', totalScore: 10 }];
      service.getResultsByCaseId.mockResolvedValue(result as any);

      expect(await controller.getResultsByCaseId(caseId)).toEqual(result);
      expect(service.getResultsByCaseId).toHaveBeenCalledWith(caseId);
    });
  });

  // --- Account Config ---

  describe('getAccountConfig', () => {
    it('should get assessment config for an account', async () => {
      const accountId = 'account-uuid';
      const result = [{ templateId: 'template-1', isEnabled: true, isMandatory: false }];
      service.getAccountConfig.mockResolvedValue(result as any);

      expect(await controller.getAccountConfig(accountId)).toEqual(result);
      expect(service.getAccountConfig).toHaveBeenCalledWith(accountId);
    });
  });

  describe('setAccountConfig', () => {
    it('should set assessment config for an account', async () => {
      const accountId = 'account-uuid';
      const body = {
        configs: [
          {
            templateId: 'template-1',
            isEnabled: true,
            isMandatory: true,
            frequency: 'per_case',
          },
          {
            templateId: 'template-2',
            isEnabled: false,
            isMandatory: false,
            frequency: 'monthly',
          },
        ],
      };
      const actorId = 'actor-uuid';
      const result = { message: 'Config updated' };
      service.setAccountConfig.mockResolvedValue(result as any);

      expect(await controller.setAccountConfig(accountId, body, actorId)).toEqual(result);
      expect(service.setAccountConfig).toHaveBeenCalledWith(accountId, body.configs, actorId);
    });
  });
});
