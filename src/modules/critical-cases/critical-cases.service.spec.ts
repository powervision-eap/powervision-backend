import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { NotFoundException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { CriticalCasesService } from './critical-cases.service';
import { CriticalCase, RiskFactor, SafetyPlan, User } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import {
  createMockRepository,
  createMockAuditService,
  createMockQueue,
} from '../../../test/utils/test-helpers';

describe('CriticalCasesService', () => {
  let service: CriticalCasesService;
  let criticalCaseRepository: ReturnType<typeof createMockRepository>;
  let riskFactorRepository: ReturnType<typeof createMockRepository>;
  let safetyPlanRepository: ReturnType<typeof createMockRepository>;
  let userRepository: ReturnType<typeof createMockRepository>;
  let emailQueue: ReturnType<typeof createMockQueue>;
  let auditService: ReturnType<typeof createMockAuditService>;

  const mockCriticalCase = {
    id: 'critical-case-uuid',
    caseId: 'case-uuid',
    riskLevel: 'high',
    riskType: 'suicide',
    status: 'active',
    description: 'High risk case',
    assessedBy: 'assessor-uuid',
    case: { caseNumber: 'CASE-001' },
    notifiedAt: null,
    reviewedBy: null,
    reviewedAt: null,
    resolvedAt: null,
    resolutionNotes: null,
    createdBy: 'actor-uuid',
    updatedBy: null,
    deletedAt: null,
  };

  const mockRiskFactor = {
    id: 'risk-factor-uuid',
    criticalCaseId: 'critical-case-uuid',
    type: 'risk',
    factor: 'Active suicidal thoughts',
    isChecked: true,
    notes: 'Requires immediate attention',
    createdBy: 'actor-uuid',
    deletedAt: null,
  };

  const mockSafetyPlan = {
    id: 'safety-plan-uuid',
    criticalCaseId: 'critical-case-uuid',
    warningSignals: 'Increased isolation',
    copingStrategies: 'Talk to a friend',
    supportContacts: 'John Doe: +639170000001',
    professionalContacts: 'Dr. Smith: +639170000002',
    environmentSafety: 'Remove sharp objects',
    reviewDate: new Date('2025-07-01'),
    agreedByEmployee: true,
    agreedAt: new Date('2025-06-15'),
    createdBy: 'actor-uuid',
    deletedAt: null,
  };

  const actorId = 'actor-uuid';

  beforeEach(async () => {
    criticalCaseRepository = createMockRepository();
    riskFactorRepository = createMockRepository();
    safetyPlanRepository = createMockRepository();
    userRepository = createMockRepository();
    emailQueue = createMockQueue();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CriticalCasesService,
        { provide: getRepositoryToken(CriticalCase), useValue: criticalCaseRepository },
        { provide: getRepositoryToken(RiskFactor), useValue: riskFactorRepository },
        { provide: getRepositoryToken(SafetyPlan), useValue: safetyPlanRepository },
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: getQueueToken('email'), useValue: emailQueue },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<CriticalCasesService>(CriticalCasesService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a critical case and log audit', async () => {
      const dto = {
        caseId: 'case-uuid',
        riskLevel: 'high' as const,
        riskType: 'suicide',
        assessmentNotes: 'Patient shows signs of distress',
        actionTaken: 'Immediate intervention scheduled',
        assessedBy: actorId,
        status: 'active' as const,
      };

      criticalCaseRepository.save.mockResolvedValue({
        id: 'critical-case-uuid',
        ...dto,
        createdBy: actorId,
      });

      const result = await service.create(dto, actorId);

      expect(criticalCaseRepository.create).toHaveBeenCalledWith({
        ...dto,
        createdBy: actorId,
      });
      expect(criticalCaseRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'critical_case',
        entityId: 'critical-case-uuid',
        actorId,
        newValue: expect.objectContaining({ id: 'critical-case-uuid' }),
      });
      expect(result.id).toBe('critical-case-uuid');
    });
  });

  describe('findAll', () => {
    it('should use default page and limit when not provided', async () => {
      criticalCaseRepository.findAndCount.mockResolvedValue([[mockCriticalCase], 1]);

      const result = await service.findAll();

      expect(criticalCaseRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
    });

    it('should handle page 2 with correct offset', async () => {
      criticalCaseRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(2, 20);

      expect(criticalCaseRepository.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 20 }),
      );
    });
  });

  describe('findById', () => {
    it('should return a critical case by id', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(mockCriticalCase);

      const result = await service.findById('critical-case-uuid');

      expect(criticalCaseRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'critical-case-uuid', deletedAt: IsNull() },
      });
      expect(result).toEqual(mockCriticalCase);
    });

    it('should throw NotFoundException if critical case not found', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('invalid-uuid')).rejects.toThrow(NotFoundException);
      await expect(service.findById('invalid-uuid')).rejects.toThrow(
        'Critical case invalid-uuid not found',
      );
    });
  });

  describe('findByCaseId', () => {
    it('should return all critical cases for a case', async () => {
      criticalCaseRepository.find.mockResolvedValue([mockCriticalCase]);

      const result = await service.findByCaseId('case-uuid');

      expect(criticalCaseRepository.find).toHaveBeenCalledWith({
        where: { caseId: 'case-uuid', deletedAt: IsNull() },
        order: { createdAt: 'DESC' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].caseId).toBe('case-uuid');
    });
  });

  describe('findByRiskLevel', () => {
    it('should use default page and limit when not provided', async () => {
      criticalCaseRepository.findAndCount.mockResolvedValue([[mockCriticalCase], 1]);

      const result = await service.findByRiskLevel('high');

      expect(criticalCaseRepository.findAndCount).toHaveBeenCalledWith({
        where: { riskLevel: 'high', deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toHaveLength(1);
    });

    it('should return paginated critical cases by risk level with custom params', async () => {
      criticalCaseRepository.findAndCount.mockResolvedValue([[mockCriticalCase], 1]);

      const result = await service.findByRiskLevel('high', 1, 20);

      expect(criticalCaseRepository.findAndCount).toHaveBeenCalledWith({
        where: { riskLevel: 'high', deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toHaveLength(1);
      expect(result.data[0].riskLevel).toBe('high');
    });
  });

  describe('update', () => {
    it('should update a critical case and log audit', async () => {
      const dto = { riskLevel: 'critical' as const, description: 'Updated description' };
      const originalCase = { ...mockCriticalCase };
      criticalCaseRepository.findOne.mockResolvedValue(originalCase);
      criticalCaseRepository.save.mockResolvedValue({
        ...mockCriticalCase,
        ...dto,
        updatedBy: actorId,
      });

      const result = await service.update('critical-case-uuid', dto, actorId);

      expect(criticalCaseRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ ...dto, updatedBy: actorId }),
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'critical_case',
        entityId: 'critical-case-uuid',
        actorId,
        oldValue: originalCase,
        newValue: expect.objectContaining(dto),
      });
      expect(result.riskLevel).toBe('critical');
    });

    it('should throw NotFoundException if critical case not found', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(null);

      await expect(service.update('invalid-uuid', {}, actorId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('softDelete', () => {
    it('should soft delete a critical case and log audit', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(mockCriticalCase);

      await service.softDelete('critical-case-uuid', actorId);

      expect(criticalCaseRepository.softDelete).toHaveBeenCalledWith('critical-case-uuid');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'critical_case',
        entityId: 'critical-case-uuid',
        actorId,
        oldValue: mockCriticalCase,
      });
    });

    it('should throw NotFoundException if critical case not found', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(null);

      await expect(service.softDelete('invalid-uuid', actorId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getRiskFactors', () => {
    it('should return risk factors ordered by type and createdAt', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(mockCriticalCase);
      riskFactorRepository.find.mockResolvedValue([mockRiskFactor]);

      const result = await service.getRiskFactors('critical-case-uuid');

      expect(criticalCaseRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'critical-case-uuid', deletedAt: IsNull() },
      });
      expect(riskFactorRepository.find).toHaveBeenCalledWith({
        where: { criticalCaseId: 'critical-case-uuid', deletedAt: IsNull() },
        order: { type: 'ASC', createdAt: 'ASC' },
      });
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual(mockRiskFactor);
    });

    it('should throw NotFoundException if critical case not found', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(null);

      await expect(service.getRiskFactors('invalid-uuid')).rejects.toThrow(NotFoundException);
    });
  });

  describe('addRiskFactor', () => {
    it('should add a risk factor and log audit', async () => {
      const dto = {
        type: 'risk' as const,
        factor: 'Active suicidal thoughts',
        isChecked: true,
        notes: 'Requires immediate attention',
      };

      criticalCaseRepository.findOne.mockResolvedValue(mockCriticalCase);
      riskFactorRepository.create.mockReturnValue({
        criticalCaseId: 'critical-case-uuid',
        ...dto,
        createdBy: actorId,
      });
      riskFactorRepository.save.mockResolvedValue({
        id: 'risk-factor-uuid',
        criticalCaseId: 'critical-case-uuid',
        ...dto,
        createdBy: actorId,
      });

      const result = await service.addRiskFactor('critical-case-uuid', dto, actorId);

      expect(riskFactorRepository.create).toHaveBeenCalledWith({
        criticalCaseId: 'critical-case-uuid',
        ...dto,
        createdBy: actorId,
      });
      expect(riskFactorRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'risk_factor',
        entityId: 'risk-factor-uuid',
        actorId,
        newValue: expect.objectContaining({ id: 'risk-factor-uuid' }),
      });
      expect(result.type).toBe('risk');
    });

    it('should throw NotFoundException if critical case not found', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(null);

      await expect(service.addRiskFactor('invalid-uuid', {} as any, actorId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getSafetyPlan', () => {
    it('should return the latest safety plan', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(mockCriticalCase);
      safetyPlanRepository.findOne.mockResolvedValue(mockSafetyPlan);

      const result = await service.getSafetyPlan('critical-case-uuid');

      expect(criticalCaseRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'critical-case-uuid', deletedAt: IsNull() },
      });
      expect(safetyPlanRepository.findOne).toHaveBeenCalledWith({
        where: { criticalCaseId: 'critical-case-uuid', deletedAt: IsNull() },
        order: { createdAt: 'DESC' },
      });
      expect(result).toEqual(mockSafetyPlan);
    });

    it('should return null if no safety plan exists', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(mockCriticalCase);
      safetyPlanRepository.findOne.mockResolvedValue(null);

      const result = await service.getSafetyPlan('critical-case-uuid');

      expect(result).toBeNull();
    });

    it('should throw NotFoundException if critical case not found', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(null);

      await expect(service.getSafetyPlan('invalid-uuid')).rejects.toThrow(NotFoundException);
    });
  });

  describe('createSafetyPlan', () => {
    it('should create a safety plan with reviewDate and agreedAt', async () => {
      const dto = {
        warningSignals: ['Increased isolation', 'Withdrawal from friends'],
        copingStrategies: ['Talk to a friend', 'Go for a walk'],
        supportContacts: [{ name: 'John Doe', phone: '+639170000001' }],
        emergencyContacts: [{ name: 'Crisis Hotline', phone: '911' }],
        environmentSafetySteps: 'Remove sharp objects',
        reviewDate: '2025-07-01',
        agreedByEmployee: true,
      };

      criticalCaseRepository.findOne.mockResolvedValue(mockCriticalCase);
      safetyPlanRepository.save.mockResolvedValue({
        id: 'safety-plan-uuid',
        criticalCaseId: 'critical-case-uuid',
        ...dto,
        reviewDate: new Date(dto.reviewDate),
        agreedAt: expect.any(Date),
        createdBy: actorId,
      });

      const result = await service.createSafetyPlan('critical-case-uuid', dto, actorId);

      expect(safetyPlanRepository.create).toHaveBeenCalledWith({
        criticalCaseId: 'critical-case-uuid',
        ...dto,
        reviewDate: new Date(dto.reviewDate),
        agreedAt: expect.any(Date),
        createdBy: actorId,
      });
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'safety_plan',
        entityId: 'safety-plan-uuid',
        actorId,
        newValue: expect.objectContaining({ id: 'safety-plan-uuid' }),
      });
      expect(result.agreedByEmployee).toBe(true);
    });

    it('should handle null reviewDate and agreedByEmployee false', async () => {
      const dto = {
        warningSignals: ['Increased isolation'],
        copingStrategies: ['Talk to a friend'],
        supportContacts: [{ name: 'John Doe', phone: '+639170000001' }],
        emergencyContacts: [{ name: 'Crisis Hotline', phone: '911' }],
        environmentSafetySteps: 'Remove sharp objects',
        agreedByEmployee: false,
      };

      criticalCaseRepository.findOne.mockResolvedValue(mockCriticalCase);
      safetyPlanRepository.save.mockResolvedValue({
        id: 'safety-plan-uuid',
        criticalCaseId: 'critical-case-uuid',
        ...dto,
        reviewDate: null,
        agreedAt: null,
        createdBy: actorId,
      });

      const result = await service.createSafetyPlan('critical-case-uuid', dto, actorId);

      expect(safetyPlanRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ reviewDate: null, agreedAt: null }),
      );
      expect(result.reviewDate).toBeNull();
      expect(result.agreedAt).toBeNull();
    });

    it('should throw NotFoundException if critical case not found', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(null);

      await expect(service.createSafetyPlan('invalid-uuid', {} as any, actorId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('notify', () => {
    const recipientId1 = 'manager-uuid';
    const recipientId2 = 'hr-uuid';

    it('should queue one email job per recipient with proper EmailJobData', async () => {
      const freshCase = { ...mockCriticalCase };
      criticalCaseRepository.findOne.mockResolvedValue(freshCase);
      criticalCaseRepository.save.mockResolvedValue({
        ...freshCase,
        notifiedAt: expect.any(Date),
        updatedBy: actorId,
      });
      userRepository.find.mockResolvedValue([
        { id: recipientId1, email: 'manager@test.com', firstName: 'Manager', lastName: 'One' },
        { id: recipientId2, email: 'hr@test.com', firstName: 'HR', lastName: 'Two' },
        { id: actorId, email: 'actor@test.com', firstName: 'Actor', lastName: 'User' },
        {
          id: 'assessor-uuid',
          email: 'assessor@test.com',
          firstName: 'Assessor',
          lastName: 'User',
        },
      ]);

      const result = await service.notify(
        'critical-case-uuid',
        [recipientId1, recipientId2],
        actorId,
      );

      expect(emailQueue.add).toHaveBeenCalledTimes(2);
      expect(emailQueue.add).toHaveBeenCalledWith(
        'critical-case-alert',
        expect.objectContaining({
          to: 'manager@test.com',
          templateCode: 'CRITICAL_CASE_ALERT',
          templateVariables: expect.objectContaining({
            caseNumber: 'CASE-001',
            riskLevel: 'high',
          }),
        }),
      );
      expect(emailQueue.add).toHaveBeenCalledWith(
        'critical-case-alert',
        expect.objectContaining({ to: 'hr@test.com' }),
      );
      expect(criticalCaseRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ notifiedAt: expect.any(Date), updatedBy: actorId }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'critical_case',
          entityId: 'critical-case-uuid',
          actorId,
        }),
      );
      expect(result.notifiedAt).toBeInstanceOf(Date);
    });

    it('should skip recipients with no email (user not found)', async () => {
      const freshCase = { ...mockCriticalCase };
      criticalCaseRepository.findOne.mockResolvedValue(freshCase);
      criticalCaseRepository.save.mockResolvedValue({ ...freshCase, notifiedAt: new Date() });
      userRepository.find.mockResolvedValue([
        { id: actorId, email: 'actor@test.com', firstName: 'Actor', lastName: 'User' },
        { id: 'assessor-uuid', email: 'a@t.com', firstName: 'A', lastName: 'B' },
        // recipientId1 missing — no email lookup result
      ]);

      await service.notify('critical-case-uuid', [recipientId1], actorId);

      expect(emailQueue.add).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if critical case not found', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(null);

      await expect(service.notify('invalid-uuid', [], actorId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('review', () => {
    it('should set reviewedBy, reviewedAt and optional resolutionNotes', async () => {
      const resolutionNotes = 'Reviewed by supervisor';
      const freshCase = { ...mockCriticalCase };
      criticalCaseRepository.findOne.mockResolvedValue(freshCase);
      criticalCaseRepository.save.mockResolvedValue({
        ...freshCase,
        reviewedBy: actorId,
        reviewedAt: expect.any(Date),
        resolutionNotes,
        updatedBy: actorId,
      });

      const result = await service.review('critical-case-uuid', resolutionNotes, actorId);

      expect(criticalCaseRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          reviewedBy: actorId,
          reviewedAt: expect.any(Date),
          resolutionNotes,
          updatedBy: actorId,
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'critical_case',
        entityId: 'critical-case-uuid',
        actorId,
        newValue: { reviewedBy: actorId, reviewedAt: expect.any(Date) },
      });
      expect(result.reviewedBy).toBe(actorId);
    });

    it('should handle null resolutionNotes', async () => {
      const freshCase = { ...mockCriticalCase, resolutionNotes: null };
      const now = new Date();
      criticalCaseRepository.findOne.mockResolvedValue(freshCase);
      criticalCaseRepository.save.mockResolvedValue({
        ...freshCase,
        reviewedBy: actorId,
        reviewedAt: now,
        updatedBy: actorId,
        resolutionNotes: null,
      });

      const result = await service.review('critical-case-uuid', null, actorId);

      expect(criticalCaseRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          reviewedBy: actorId,
          reviewedAt: expect.any(Date),
          updatedBy: actorId,
        }),
      );
      expect(result.reviewedBy).toBe(actorId);
      expect(result.reviewedAt).toEqual(now);
      expect(result.resolutionNotes).toBeNull();
    });

    it('should throw NotFoundException if critical case not found', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(null);

      await expect(service.review('invalid-uuid', null, actorId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('resolve', () => {
    it('should set status to resolved, resolvedAt and resolutionNotes', async () => {
      const resolutionNotes = 'Case successfully resolved';
      const freshCase = { ...mockCriticalCase };
      criticalCaseRepository.findOne.mockResolvedValue(freshCase);
      criticalCaseRepository.save.mockResolvedValue({
        ...freshCase,
        status: 'resolved',
        resolutionNotes,
        resolvedAt: expect.any(Date),
        updatedBy: actorId,
      });

      const result = await service.resolve('critical-case-uuid', resolutionNotes, actorId);

      expect(criticalCaseRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'resolved',
          resolutionNotes,
          resolvedAt: expect.any(Date),
          updatedBy: actorId,
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'critical_case',
        entityId: 'critical-case-uuid',
        actorId,
        newValue: { status: 'resolved', resolvedAt: expect.any(Date) },
      });
      expect(result.status).toBe('resolved');
      expect(result.resolutionNotes).toBe(resolutionNotes);
    });

    it('should throw NotFoundException if critical case not found', async () => {
      criticalCaseRepository.findOne.mockResolvedValue(null);

      await expect(service.resolve('invalid-uuid', 'notes', actorId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getDashboard', () => {
    it('should aggregate cases by riskLevel and status', async () => {
      const cases = [
        { ...mockCriticalCase, riskLevel: 'high', status: 'active' },
        { ...mockCriticalCase, riskLevel: 'high', status: 'active' },
        { ...mockCriticalCase, riskLevel: 'critical', status: 'active' },
        { ...mockCriticalCase, riskLevel: 'medium', status: 'resolved' },
      ];
      criticalCaseRepository.find.mockResolvedValue(cases);

      const result = await service.getDashboard();

      expect(criticalCaseRepository.find).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        select: ['riskLevel', 'status'],
      });
      expect(result.total).toBe(4);
      expect(result.activeCount).toBe(3);
      expect(result.byRiskLevel).toEqual({
        high: 2,
        critical: 1,
        medium: 1,
      });
      expect(result.byStatus).toEqual({
        active: 3,
        resolved: 1,
      });
    });

    it('should handle empty cases', async () => {
      criticalCaseRepository.find.mockResolvedValue([]);

      const result = await service.getDashboard();

      expect(result.total).toBe(0);
      expect(result.activeCount).toBe(0);
      expect(result.byRiskLevel).toEqual({});
      expect(result.byStatus).toEqual({});
    });

    it('should count multiple instances correctly', async () => {
      const cases = [
        { ...mockCriticalCase, riskLevel: 'high', status: 'active' },
        { ...mockCriticalCase, riskLevel: 'high', status: 'active' },
        { ...mockCriticalCase, riskLevel: 'high', status: 'active' },
      ];
      criticalCaseRepository.find.mockResolvedValue(cases);

      const result = await service.getDashboard();

      expect(result.byRiskLevel.high).toBe(3);
      expect(result.byStatus.active).toBe(3);
      expect(result.activeCount).toBe(3);
    });
  });
});
