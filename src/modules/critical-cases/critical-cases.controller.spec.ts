import { Test, TestingModule } from '@nestjs/testing';
import { CriticalCasesController } from './critical-cases.controller';
import { CriticalCasesService } from './critical-cases.service';
import {
  CreateCriticalCaseDto,
  UpdateCriticalCaseDto,
  CreateRiskFactorDto,
  CreateSafetyPlanDto,
} from './dto';
import { PermissionGuard } from '@/common/guards';

describe('CriticalCasesController', () => {
  let controller: CriticalCasesController;
  let service: jest.Mocked<CriticalCasesService>;

  const mockCriticalCase = {
    id: 'critical-case-uuid',
    caseId: 'case-uuid',
    case: null,
    riskLevel: 'high',
    riskType: 'suicidal_ideation',
    assessmentNotes: 'Patient expressed suicidal thoughts',
    actionTaken: 'Immediate intervention scheduled',
    assessedBy: 'counselor-uuid',
    assessor: null,
    status: 'active',
    notifiedAt: null,
    reviewedBy: null,
    reviewedAt: null,
    resolutionNotes: null,
    resolvedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: null,
    updatedBy: null,
    deletedAt: null,
  } as any;

  const mockPaginatedResponse = {
    data: [mockCriticalCase],
    meta: {
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    },
  };

  const mockDashboard = {
    total: 5,
    activeCount: 3,
    byRiskLevel: { high: 2, medium: 2, low: 1 },
    byStatus: { active: 3, under_review: 1, resolved: 1 },
  } as any;

  beforeEach(async () => {
    const mockService = {
      create: jest.fn(),
      findAll: jest.fn(),
      getDashboard: jest.fn(),
      findByRiskLevel: jest.fn(),
      findByCaseId: jest.fn(),
      findById: jest.fn(),
      getRiskFactors: jest.fn(),
      addRiskFactor: jest.fn(),
      getSafetyPlan: jest.fn(),
      createSafetyPlan: jest.fn(),
      notify: jest.fn(),
      review: jest.fn(),
      resolve: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CriticalCasesController],
      providers: [{ provide: CriticalCasesService, useValue: mockService }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<CriticalCasesController>(CriticalCasesController);
    service = module.get(CriticalCasesService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should create a critical case', async () => {
      const dto: CreateCriticalCaseDto = {
        caseId: 'case-uuid',
        riskLevel: 'high',
        riskType: 'suicidal_ideation',
        assessmentNotes: 'Patient expressed suicidal thoughts',
        actionTaken: 'Immediate intervention scheduled',
        assessedBy: 'counselor-uuid',
        status: 'active',
      };

      service.create.mockResolvedValue(mockCriticalCase);

      const result = await controller.create(dto, 'actor-uuid');

      expect(result).toEqual(mockCriticalCase);
      expect(service.create).toHaveBeenCalledWith(dto, 'actor-uuid');
    });
  });

  describe('findAll', () => {
    it('should use default page and limit when not provided', async () => {
      service.findAll.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findAll();

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findAll).toHaveBeenCalledWith(1, 20);
    });

    it('should return paginated critical cases with custom values', async () => {
      service.findAll.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findAll(3, 10);

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findAll).toHaveBeenCalledWith(3, 10);
    });
  });

  describe('getDashboard', () => {
    it('should return dashboard statistics', async () => {
      service.getDashboard.mockResolvedValue(mockDashboard);

      const result = await controller.getDashboard();

      expect(result).toEqual(mockDashboard);
      expect(service.getDashboard).toHaveBeenCalled();
    });
  });

  describe('findByRiskLevel', () => {
    it('should return critical cases by risk level', async () => {
      service.findByRiskLevel.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findByRiskLevel('high', 1, 20);

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findByRiskLevel).toHaveBeenCalledWith('high', 1, 20);
    });

    it('should use default page and limit when not provided', async () => {
      service.findByRiskLevel.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findByRiskLevel('medium');

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findByRiskLevel).toHaveBeenCalledWith('medium', 1, 20);
    });

    it('should accept custom page and limit', async () => {
      service.findByRiskLevel.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findByRiskLevel('low', 3, 15);

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findByRiskLevel).toHaveBeenCalledWith('low', 3, 15);
    });
  });

  describe('findByCase', () => {
    it('should return critical cases by case ID', async () => {
      service.findByCaseId.mockResolvedValue([mockCriticalCase]);

      const result = await controller.findByCase('case-uuid');

      expect(result).toEqual([mockCriticalCase]);
      expect(service.findByCaseId).toHaveBeenCalledWith('case-uuid');
    });
  });

  describe('findById', () => {
    it('should return critical case by ID', async () => {
      service.findById.mockResolvedValue(mockCriticalCase);

      const result = await controller.findById('critical-case-uuid');

      expect(result).toEqual(mockCriticalCase);
      expect(service.findById).toHaveBeenCalledWith('critical-case-uuid');
    });
  });

  describe('getRiskFactors', () => {
    it('should return risk factors for a critical case', async () => {
      const mockFactors = [{ factor: 'risk1' }, { factor: 'risk2' }] as any;
      service.getRiskFactors.mockResolvedValue(mockFactors);

      const result = await controller.getRiskFactors('critical-case-uuid');

      expect(result).toEqual(mockFactors);
      expect(service.getRiskFactors).toHaveBeenCalledWith('critical-case-uuid');
    });
  });

  describe('addRiskFactor', () => {
    it('should add a risk factor', async () => {
      const dto: CreateRiskFactorDto = {
        type: 'risk',
        factor: 'Recent loss of job',
        isChecked: true,
        notes: 'Requires monitoring',
      };

      const mockFactor = { id: 'factor-uuid', ...dto } as any;
      service.addRiskFactor.mockResolvedValue(mockFactor);

      const result = await controller.addRiskFactor('critical-case-uuid', dto, 'actor-uuid');

      expect(result).toEqual(mockFactor);
      expect(service.addRiskFactor).toHaveBeenCalledWith('critical-case-uuid', dto, 'actor-uuid');
    });
  });

  describe('getSafetyPlan', () => {
    it('should return safety plan for a critical case', async () => {
      const mockPlan = { id: 'plan-uuid', criticalCaseId: 'critical-case-uuid' } as any;
      service.getSafetyPlan.mockResolvedValue(mockPlan);

      const result = await controller.getSafetyPlan('critical-case-uuid');

      expect(result).toEqual(mockPlan);
      expect(service.getSafetyPlan).toHaveBeenCalledWith('critical-case-uuid');
    });
  });

  describe('createSafetyPlan', () => {
    it('should create a safety plan', async () => {
      const dto: CreateSafetyPlanDto = {
        warningSignals: ['Feeling hopeless', 'withdrawal'],
        copingStrategies: ['Deep breathing', 'call friend'],
        supportContacts: [{ name: 'John', phone: '555-0100' }],
        emergencyContacts: [{ name: 'National Suicide Prevention', phone: '988' }],
        environmentSafetySteps: 'Remove harmful items',
        agreedByEmployee: true,
        reviewDate: '2026-04-15',
      };

      const mockPlan = { id: 'plan-uuid', criticalCaseId: 'critical-case-uuid' } as any;
      service.createSafetyPlan.mockResolvedValue(mockPlan);

      const result = await controller.createSafetyPlan('critical-case-uuid', dto, 'actor-uuid');

      expect(result).toEqual(mockPlan);
      expect(service.createSafetyPlan).toHaveBeenCalledWith(
        'critical-case-uuid',
        dto,
        'actor-uuid',
      );
    });
  });

  describe('notify', () => {
    it('should send notification for a critical case', async () => {
      const body = { recipients: ['user1-uuid', 'user2-uuid'] };
      service.notify.mockResolvedValue({ notifiedAt: new Date() });

      const result = await controller.notify('critical-case-uuid', body, 'actor-uuid');

      expect(result).toEqual({ notifiedAt: expect.any(Date) });
      expect(service.notify).toHaveBeenCalledWith(
        'critical-case-uuid',
        body.recipients,
        'actor-uuid',
      );
    });
  });

  describe('review', () => {
    it('should mark critical case as reviewed', async () => {
      const body = { resolutionNotes: 'Reviewed by team' };
      const reviewedCase = {
        ...mockCriticalCase,
        reviewedAt: new Date(),
        resolutionNotes: body.resolutionNotes,
      };
      service.review.mockResolvedValue(reviewedCase);

      const result = await controller.review('critical-case-uuid', body, 'actor-uuid');

      expect(result).toEqual(reviewedCase);
      expect(service.review).toHaveBeenCalledWith(
        'critical-case-uuid',
        body.resolutionNotes,
        'actor-uuid',
      );
    });

    it('should mark as reviewed without resolution notes', async () => {
      const body = {};
      const reviewedCase = { ...mockCriticalCase, reviewedAt: new Date() };
      service.review.mockResolvedValue(reviewedCase);

      const result = await controller.review('critical-case-uuid', body, 'actor-uuid');

      expect(result).toEqual(reviewedCase);
      expect(service.review).toHaveBeenCalledWith('critical-case-uuid', null, 'actor-uuid');
    });
  });

  describe('resolve', () => {
    it('should resolve a critical case', async () => {
      const body = { resolutionNotes: 'Case resolved, patient stable' };
      const resolvedCase = {
        ...mockCriticalCase,
        status: 'resolved',
        resolutionNotes: body.resolutionNotes,
        resolvedAt: new Date(),
      };
      service.resolve.mockResolvedValue(resolvedCase);

      const result = await controller.resolve('critical-case-uuid', body, 'actor-uuid');

      expect(result).toEqual(resolvedCase);
      expect(service.resolve).toHaveBeenCalledWith(
        'critical-case-uuid',
        body.resolutionNotes,
        'actor-uuid',
      );
    });
  });

  describe('update', () => {
    it('should update a critical case', async () => {
      const dto: UpdateCriticalCaseDto = {
        riskLevel: 'medium',
      };

      const updatedCase = { ...mockCriticalCase, ...dto };
      service.update.mockResolvedValue(updatedCase);

      const result = await controller.update('critical-case-uuid', dto, 'actor-uuid');

      expect(result).toEqual(updatedCase);
      expect(service.update).toHaveBeenCalledWith('critical-case-uuid', dto, 'actor-uuid');
    });
  });

  describe('remove', () => {
    it('should soft delete a critical case', async () => {
      service.softDelete.mockResolvedValue(undefined);

      const result = await controller.remove('critical-case-uuid', 'actor-uuid');

      expect(result).toEqual({ message: 'Critical case deleted successfully' });
      expect(service.softDelete).toHaveBeenCalledWith('critical-case-uuid', 'actor-uuid');
    });
  });
});
