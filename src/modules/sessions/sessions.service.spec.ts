import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { SessionsService } from './sessions.service';
import { Session, Contract, Provider } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { OutlookService } from '@/integrations/outlook/outlook.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createSession, createContract } from '../../../test/utils/fixtures';
import { CreateSessionDto, UpdateSessionDto, CompleteSessionDto, RecordAttendanceDto } from './dto';
import { IsNull, Between } from 'typeorm';

describe('SessionsService', () => {
  let service: SessionsService;
  let sessionRepository: ReturnType<typeof createMockRepository>;
  let contractRepository: ReturnType<typeof createMockRepository>;
  let providerRepository: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;
  let outlookService: { syncSessionToCalendar: jest.Mock; deleteCalendarEvent: jest.Mock };

  const mockActorId = 'actor-uuid';

  beforeEach(async () => {
    sessionRepository = createMockRepository();
    contractRepository = createMockRepository();
    providerRepository = createMockRepository();
    auditService = createMockAuditService();
    outlookService = {
      syncSessionToCalendar: jest.fn().mockResolvedValue(null),
      deleteCalendarEvent: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionsService,
        {
          provide: getRepositoryToken(Session),
          useValue: sessionRepository,
        },
        {
          provide: getRepositoryToken(Contract),
          useValue: contractRepository,
        },
        {
          provide: getRepositoryToken(Provider),
          useValue: providerRepository,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
        {
          provide: OutlookService,
          useValue: outlookService,
        },
        {
          provide: getQueueToken('notification'),
          useValue: { add: jest.fn() },
        },
        {
          provide: getQueueToken('email'),
          useValue: { add: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<SessionsService>(SessionsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a session with parsed scheduledAt date', async () => {
      const dto: CreateSessionDto = {
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        scheduledAt: '2025-06-15T10:00:00Z',
        sessionNumber: 1,
        sessionType: 'face_to_face',
        status: 'scheduled',
      };

      const mockSession = createSession({
        ...dto,
        scheduledAt: new Date(dto.scheduledAt),
        createdBy: mockActorId,
      });

      sessionRepository.save.mockResolvedValue(mockSession);

      const result = await service.create(dto, mockActorId);

      expect(sessionRepository.create).toHaveBeenCalledWith({
        ...dto,
        scheduledAt: new Date(dto.scheduledAt),
        createdBy: mockActorId,
      });
      expect(sessionRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'session',
        entityId: mockSession.id,
        actorId: mockActorId,
        newValue: mockSession,
      });
      expect(result).toEqual(mockSession);
      expect(result.scheduledAt).toBeInstanceOf(Date);
    });

    it('should include createdBy in the saved session', async () => {
      const dto: CreateSessionDto = {
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        scheduledAt: '2025-06-15T10:00:00Z',
        sessionNumber: 1,
        sessionType: 'face_to_face',
        status: 'scheduled',
      };

      const mockSession = createSession({ ...dto, createdBy: mockActorId });
      sessionRepository.save.mockResolvedValue(mockSession);

      await service.create(dto, mockActorId);

      const createArg = sessionRepository.create.mock.calls[0][0];
      expect(createArg.createdBy).toBe(mockActorId);
    });
  });

  describe('findAll', () => {
    it('should return paginated sessions', async () => {
      const mockSessions = [createSession({ id: 'session-1' }), createSession({ id: 'session-2' })];

      sessionRepository.findAndCount.mockResolvedValue([mockSessions, 2]);

      const result = await service.findAll(1, 20);

      expect(sessionRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.data).toEqual(mockSessions);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
    });

    it('should handle pagination correctly for page 3', async () => {
      const mockSessions = [createSession({ id: 'session-1' })];
      sessionRepository.findAndCount.mockResolvedValue([mockSessions, 45]);

      const result = await service.findAll(3, 20);

      expect(sessionRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 40,
        take: 20,
        order: { createdAt: 'DESC' },
      });
      expect(result.meta.page).toBe(3);
    });

    it('should exclude soft-deleted sessions', async () => {
      sessionRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll();

      expect(sessionRepository.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deletedAt: IsNull() },
        }),
      );
    });
  });

  describe('findById', () => {
    it('should return a session by id', async () => {
      const mockSession = createSession({ id: 'session-1' });
      sessionRepository.findOne.mockResolvedValue(mockSession);

      const result = await service.findById('session-1');

      expect(sessionRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'session-1', deletedAt: IsNull() },
      });
      expect(result).toEqual(mockSession);
    });

    it('should throw NotFoundException if session not found', async () => {
      sessionRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('nonexistent-id')).rejects.toThrow(NotFoundException);
      await expect(service.findById('nonexistent-id')).rejects.toThrow(
        'Session nonexistent-id not found',
      );
    });

    it('should exclude soft-deleted sessions', async () => {
      sessionRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('deleted-session-id')).rejects.toThrow(NotFoundException);
      expect(sessionRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'deleted-session-id', deletedAt: IsNull() },
      });
    });
  });

  describe('findByCaseId', () => {
    it('should return paginated sessions ordered by sessionNumber ASC', async () => {
      const mockSessions = [
        createSession({ id: 'session-1', caseId: 'case-1', sessionNumber: 1 }),
        createSession({ id: 'session-2', caseId: 'case-1', sessionNumber: 2 }),
      ];

      sessionRepository.findAndCount.mockResolvedValue([mockSessions, 2]);

      const result = await service.findByCaseId('case-1', 1, 20);

      expect(sessionRepository.findAndCount).toHaveBeenCalledWith({
        where: { caseId: 'case-1', deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { sessionNumber: 'ASC' },
      });
      expect(result.data).toEqual(mockSessions);
      expect(result.meta.total).toBe(2);
    });

    it('should handle empty results', async () => {
      sessionRepository.findAndCount.mockResolvedValue([[], 0]);

      const result = await service.findByCaseId('case-with-no-sessions');

      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
    });
  });

  describe('update', () => {
    it('should update a session', async () => {
      const existingSession = createSession({
        id: 'session-1',
        sessionType: 'face_to_face',
      });
      const dto: UpdateSessionDto = { sessionType: 'video_call' };

      sessionRepository.findOne.mockResolvedValue(existingSession);

      const updatedSession = {
        ...existingSession,
        ...dto,
        updatedBy: mockActorId,
      };
      sessionRepository.save.mockResolvedValue(updatedSession);

      const result = await service.update('session-1', dto, mockActorId);

      expect(sessionRepository.findOne).toHaveBeenCalled();
      expect(sessionRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionType: 'video_call',
          updatedBy: mockActorId,
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'session',
        entityId: 'session-1',
        actorId: mockActorId,
        oldValue: existingSession,
        newValue: updatedSession,
      });
      expect(result).toEqual(updatedSession);
    });

    it('should parse scheduledAt if present in dto', async () => {
      const existingSession = createSession({ id: 'session-1' });
      const dto: UpdateSessionDto = {
        scheduledAt: '2025-07-20T14:00:00Z',
      };

      sessionRepository.findOne.mockResolvedValue(existingSession);
      sessionRepository.save.mockResolvedValue(existingSession);

      await service.update('session-1', dto, mockActorId);

      const savedEntity = sessionRepository.save.mock.calls[0][0];
      expect(savedEntity.scheduledAt).toEqual(new Date(dto.scheduledAt!));
    });

    it('should throw NotFoundException if session not found', async () => {
      sessionRepository.findOne.mockResolvedValue(null);

      const dto: UpdateSessionDto = { sessionType: 'video_call' };

      await expect(service.update('nonexistent-id', dto, mockActorId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('complete', () => {
    it('should complete a session and increment contract sessionsUsed', async () => {
      const mockSession = createSession({
        id: 'session-1',
        status: 'scheduled',
        case: {
          id: 'case-1',
          account: {
            id: 'account-1',
          },
        },
      });

      const mockContract = createContract({
        id: 'contract-1',
        accountId: 'account-1',
        status: 'active',
        sessionsUsed: 5,
      });

      const dto: CompleteSessionDto = {
        duration: 60,
        notes: 'Session completed successfully',
      };

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(mockContract);

      const updatedSession = {
        ...mockSession,
        status: 'completed',
        completedAt: expect.any(Date),
        duration: dto.duration,
        notes: dto.notes,
        updatedBy: mockActorId,
      };
      sessionRepository.save.mockResolvedValue(updatedSession);
      contractRepository.save.mockResolvedValue({
        ...mockContract,
        sessionsUsed: 6,
      });

      const result = await service.complete('session-1', dto, mockActorId);

      expect(sessionRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'session-1', deletedAt: IsNull() },
        relations: ['case', 'case.account'],
      });
      expect(sessionRepository.save).toHaveBeenCalled();
      expect(contractRepository.save).toHaveBeenCalled();
      expect(result.status).toBe('completed');
      expect(auditService.log).toHaveBeenCalledTimes(2); // session and contract
    });

    it('should throw NotFoundException if session not found', async () => {
      sessionRepository.findOne.mockResolvedValue(null);

      const dto: CompleteSessionDto = { duration: 60 };

      await expect(service.complete('nonexistent-id', dto, mockActorId)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.complete('nonexistent-id', dto, mockActorId)).rejects.toThrow(
        'Session nonexistent-id not found',
      );
    });

    it('should throw BadRequestException if session already completed', async () => {
      const mockSession = createSession({
        id: 'session-1',
        status: 'completed',
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);

      const dto: CompleteSessionDto = { duration: 60 };

      await expect(service.complete('session-1', dto, mockActorId)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.complete('session-1', dto, mockActorId)).rejects.toThrow(
        'Session session-1 is already completed',
      );
      expect(sessionRepository.save).not.toHaveBeenCalled();
    });

    it('should set completedAt timestamp', async () => {
      const mockSession = createSession({
        id: 'session-1',
        status: 'scheduled',
        case: { id: 'case-1', account: { id: 'account-1' } },
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(null);
      sessionRepository.save.mockResolvedValue(mockSession);

      const dto: CompleteSessionDto = { duration: 60 };

      await service.complete('session-1', dto, mockActorId);

      const savedSession = sessionRepository.save.mock.calls[0][0];
      expect(savedSession.completedAt).toBeInstanceOf(Date);
      expect(savedSession.status).toBe('completed');
      expect(savedSession.duration).toBe(60);
      expect(savedSession.updatedBy).toBe(mockActorId);
    });

    it('should handle contract with null sessionsUsed', async () => {
      const mockSession = createSession({
        id: 'session-null-used',
        status: 'scheduled',
        case: { id: 'case-1', account: { id: 'account-1' } },
      });

      const mockContract = createContract({
        id: 'contract-null',
        accountId: 'account-1',
        status: 'active',
        sessionsUsed: null,
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(mockContract);
      sessionRepository.save.mockResolvedValue({ ...mockSession, status: 'completed' });
      contractRepository.save.mockResolvedValue({ ...mockContract, sessionsUsed: 1 });

      const dto: CompleteSessionDto = { duration: 60 };

      await service.complete('session-null-used', dto, mockActorId);

      expect(contractRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ sessionsUsed: 1 }),
      );
    });

    it('should handle session without active contract', async () => {
      const mockSession = createSession({
        id: 'session-1',
        status: 'scheduled',
        case: { id: 'case-1', account: { id: 'account-1' } },
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(null);
      sessionRepository.save.mockResolvedValue(mockSession);

      const dto: CompleteSessionDto = { duration: 60 };

      await service.complete('session-1', dto, mockActorId);

      expect(contractRepository.save).not.toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledTimes(1); // only session audit
    });

    it('should log audit for both session and contract updates', async () => {
      const mockSession = createSession({
        id: 'session-1',
        status: 'scheduled',
        case: { id: 'case-1', account: { id: 'account-1' } },
      });

      const mockContract = createContract({
        id: 'contract-1',
        accountId: 'account-1',
        status: 'active',
        sessionsUsed: 3,
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(mockContract);
      sessionRepository.save.mockResolvedValue(mockSession);
      contractRepository.save.mockResolvedValue(mockContract);

      const dto: CompleteSessionDto = { duration: 60 };

      await service.complete('session-1', dto, mockActorId);

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'contract',
          entityId: 'contract-1',
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'session',
          entityId: 'session-1',
        }),
      );
    });
  });

  describe('softDelete', () => {
    it('should soft delete a session', async () => {
      const mockSession = createSession({ id: 'session-1' });
      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.softDelete.mockResolvedValue({ affected: 1 });

      await service.softDelete('session-1', mockActorId);

      expect(sessionRepository.findOne).toHaveBeenCalled();
      expect(sessionRepository.softDelete).toHaveBeenCalledWith('session-1');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'session',
        entityId: 'session-1',
        actorId: mockActorId,
        oldValue: mockSession,
      });
    });

    it('should throw NotFoundException if session not found', async () => {
      sessionRepository.findOne.mockResolvedValue(null);

      await expect(service.softDelete('nonexistent-id', mockActorId)).rejects.toThrow(
        NotFoundException,
      );
      expect(sessionRepository.softDelete).not.toHaveBeenCalled();
    });
  });

  describe('recordAttendance', () => {
    it('should record completed attendance', async () => {
      const mockSession = createSession({ id: 'session-1', status: 'scheduled' });
      const dto: RecordAttendanceDto = {
        attendance: 'completed',
        duration: 60,
        notes: 'Session went well',
      };

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue({
        ...mockSession,
        attendance: 'completed',
        status: 'completed',
        completedAt: expect.any(Date),
        duration: 60,
        notes: dto.notes,
      });

      const result = await service.recordAttendance('session-1', dto, mockActorId);

      expect(result.attendance).toBe('completed');
      expect(result.status).toBe('completed');
      expect(auditService.log).toHaveBeenCalled();
    });

    it('should record no_show attendance', async () => {
      const mockSession = createSession({ id: 'session-1', status: 'scheduled' });
      const dto: RecordAttendanceDto = {
        attendance: 'no_show',
        noShowNotes: 'Employee did not attend',
      };

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue({
        ...mockSession,
        attendance: 'no_show',
        status: 'no_show',
        noShowNotes: dto.noShowNotes,
      });

      const result = await service.recordAttendance('session-1', dto, mockActorId);

      expect(result.attendance).toBe('no_show');
      expect(result.status).toBe('no_show');
    });

    it('should record cancelled attendance', async () => {
      const mockSession = createSession({ id: 'session-1', status: 'scheduled' });
      const dto: RecordAttendanceDto = {
        attendance: 'cancelled',
        cancellationReason: 'Employee sick',
        cancelledBy: 'employee',
      };

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue({
        ...mockSession,
        attendance: 'cancelled',
        status: 'cancelled',
        cancellationReason: dto.cancellationReason,
        cancelledBy: dto.cancelledBy,
      });

      const result = await service.recordAttendance('session-1', dto, mockActorId);

      expect(result.attendance).toBe('cancelled');
      expect(result.status).toBe('cancelled');
    });

    it('should set optional fields when provided', async () => {
      const mockSession = createSession({ id: 'session-1' });
      const dto: RecordAttendanceDto = {
        attendance: 'completed',
        problemCategoryId: 'category-1',
        followUpRequired: true,
        followUpNotes: 'Need follow-up',
        notes: 'Session notes',
        duration: 45,
      };

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue(mockSession);

      await service.recordAttendance('session-1', dto, mockActorId);

      const savedSession = sessionRepository.save.mock.calls[0][0];
      expect(savedSession.problemCategoryId).toBe('category-1');
      expect(savedSession.followUpRequired).toBe(true);
      expect(savedSession.followUpNotes).toBe('Need follow-up');
      expect(savedSession.notes).toBe('Session notes');
    });
  });

  describe('findByProviderId', () => {
    it('should return paginated sessions with case relation', async () => {
      const mockSessions = [
        createSession({ id: 'session-1', providerId: 'provider-1' }),
        createSession({ id: 'session-2', providerId: 'provider-1' }),
      ];

      sessionRepository.findAndCount.mockResolvedValue([mockSessions, 2]);

      const result = await service.findByProviderId('provider-1', 1, 20);

      expect(sessionRepository.findAndCount).toHaveBeenCalledWith({
        where: { providerId: 'provider-1', deletedAt: IsNull() },
        relations: ['case'],
        skip: 0,
        take: 20,
        order: { scheduledAt: 'DESC' },
      });
      expect(result.data).toEqual(mockSessions);
      expect(result.meta.total).toBe(2);
    });

    it('should handle empty results', async () => {
      sessionRepository.findAndCount.mockResolvedValue([[], 0]);

      const result = await service.findByProviderId('provider-with-no-sessions');

      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
    });
  });

  describe('getProviderSchedule', () => {
    it('should return sessions within date range', async () => {
      const mockSessions = [
        createSession({ id: 'session-1', providerId: 'provider-1' }),
        createSession({ id: 'session-2', providerId: 'provider-1' }),
      ];

      sessionRepository.find.mockResolvedValue(mockSessions);

      const start = '2025-06-01T00:00:00Z';
      const end = '2025-06-30T23:59:59Z';

      const result = await service.getProviderSchedule('provider-1', start, end);

      expect(sessionRepository.find).toHaveBeenCalledWith({
        where: {
          providerId: 'provider-1',
          scheduledAt: Between(new Date(start), new Date(end)),
          deletedAt: IsNull(),
        },
        relations: ['case'],
        order: { scheduledAt: 'ASC' },
      });
      expect(result).toEqual(mockSessions);
    });

    it('should return empty array if no sessions in range', async () => {
      sessionRepository.find.mockResolvedValue([]);

      const result = await service.getProviderSchedule(
        'provider-1',
        '2025-12-01T00:00:00Z',
        '2025-12-31T23:59:59Z',
      );

      expect(result).toEqual([]);
    });
  });

  describe('findUnscheduled', () => {
    it('should return paginated unscheduled sessions', async () => {
      const mockSessions = [
        createSession({ id: 'session-1', providerId: null, status: 'scheduled' }),
        createSession({ id: 'session-2', providerId: null, status: 'scheduled' }),
      ];

      const mockQueryBuilder: any = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([mockSessions, 2]),
      };
      sessionRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      const result = await service.findUnscheduled(1, 20);

      expect(sessionRepository.createQueryBuilder).toHaveBeenCalledWith('session');
      expect(mockQueryBuilder.where).toHaveBeenCalledWith('session.provider_id IS NULL');
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith('session.deleted_at IS NULL');
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith('session.status = :status', {
        status: 'scheduled',
      });
      expect(mockQueryBuilder.skip).toHaveBeenCalledWith(0);
      expect(mockQueryBuilder.take).toHaveBeenCalledWith(20);
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('session.scheduled_at', 'ASC');
      expect(result.data).toEqual(mockSessions);
      expect(result.meta.total).toBe(2);
    });

    it('should handle pagination correctly', async () => {
      const mockQueryBuilder: any = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      };
      sessionRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      await service.findUnscheduled(2, 10);

      expect(mockQueryBuilder.skip).toHaveBeenCalledWith(10);
      expect(mockQueryBuilder.take).toHaveBeenCalledWith(10);
    });

    it('should use default page and limit when not provided', async () => {
      const mockQueryBuilder: any = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      };
      sessionRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);

      await service.findUnscheduled();

      expect(mockQueryBuilder.skip).toHaveBeenCalledWith(0);
      expect(mockQueryBuilder.take).toHaveBeenCalledWith(20);
    });
  });

  describe('assignProvider', () => {
    it('should assign provider to session', async () => {
      const mockSession = createSession({ id: 'session-1', providerId: null });
      const providerId = 'provider-1';

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue({
        ...mockSession,
        providerId,
        updatedBy: mockActorId,
      });

      const result = await service.assignProvider('session-1', providerId, null, mockActorId);

      expect(sessionRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'session',
        entityId: 'session-1',
        actorId: mockActorId,
        newValue: { providerId, scheduledAt: expect.anything() },
      });
      expect(result.providerId).toBe(providerId);
    });

    it('should update scheduledAt if provided', async () => {
      const mockSession = createSession({ id: 'session-1', providerId: null });
      const providerId = 'provider-1';
      const scheduledAt = '2025-07-01T10:00:00Z';

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue(mockSession);

      await service.assignProvider('session-1', providerId, scheduledAt, mockActorId);

      const savedSession = sessionRepository.save.mock.calls[0][0];
      expect(savedSession.providerId).toBe(providerId);
      expect(savedSession.scheduledAt).toEqual(new Date(scheduledAt));
      expect(savedSession.updatedBy).toBe(mockActorId);
    });

    it('should not update scheduledAt if not provided', async () => {
      const originalDate = new Date('2025-06-15T10:00:00Z');
      const mockSession = createSession({
        id: 'session-1',
        providerId: null,
        scheduledAt: originalDate,
      });
      const providerId = 'provider-1';

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue(mockSession);

      await service.assignProvider('session-1', providerId, null, mockActorId);

      const savedSession = sessionRepository.save.mock.calls[0][0];
      expect(savedSession.scheduledAt).toEqual(originalDate);
    });
  });

  describe('checkSessionLimit', () => {
    it('should return session limit status', async () => {
      const mockSession = createSession({
        id: 'session-1',
        caseId: 'case-1',
        case: { id: 'case-1', accountId: 'account-1' },
      });

      const mockContract = createContract({
        id: 'contract-1',
        accountId: 'account-1',
        status: 'active',
        sessionLimit: 10,
        sessionsUsed: 5,
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(mockContract);

      const result = await service.checkSessionLimit('case-1');

      expect(sessionRepository.findOne).toHaveBeenCalledWith({
        where: { caseId: 'case-1', deletedAt: IsNull() },
        relations: ['case'],
      });
      expect(contractRepository.findOne).toHaveBeenCalledWith({
        where: { accountId: 'account-1', status: 'active', deletedAt: IsNull() },
        order: { startDate: 'DESC' },
      });
      expect(result).toEqual({
        used: 5,
        included: 10,
        warning: false,
        blocked: false,
      });
    });

    it('should return warning when 80% of limit reached', async () => {
      const mockSession = createSession({
        caseId: 'case-1',
        case: { id: 'case-1', accountId: 'account-1' },
      });

      const mockContract = createContract({
        accountId: 'account-1',
        status: 'active',
        sessionLimit: 10,
        sessionsUsed: 8,
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(mockContract);

      const result = await service.checkSessionLimit('case-1');

      expect(result.warning).toBe(true);
      expect(result.blocked).toBe(false);
    });

    it('should return blocked when limit reached', async () => {
      const mockSession = createSession({
        caseId: 'case-1',
        case: { id: 'case-1', accountId: 'account-1' },
      });

      const mockContract = createContract({
        accountId: 'account-1',
        status: 'active',
        sessionLimit: 10,
        sessionsUsed: 10,
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(mockContract);

      const result = await service.checkSessionLimit('case-1');

      expect(result.warning).toBe(true);
      expect(result.blocked).toBe(true);
    });

    it('should return zeros if session not found', async () => {
      sessionRepository.findOne.mockResolvedValue(null);

      const result = await service.checkSessionLimit('nonexistent-case');

      expect(result).toEqual({
        used: 0,
        included: 0,
        warning: false,
        blocked: false,
      });
    });

    it('should return zeros if no active contract', async () => {
      const mockSession = createSession({
        caseId: 'case-1',
        case: { id: 'case-1', accountId: 'account-1' },
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(null);

      const result = await service.checkSessionLimit('case-1');

      expect(result).toEqual({
        used: 0,
        included: 0,
        warning: false,
        blocked: false,
      });
    });

    it('should handle null sessionsUsed in contract', async () => {
      const mockSession = createSession({
        caseId: 'case-1',
        case: { id: 'case-1', accountId: 'account-1' },
      });

      const mockContract = createContract({
        accountId: 'account-1',
        status: 'active',
        sessionLimit: 10,
        sessionsUsed: null,
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(mockContract);

      const result = await service.checkSessionLimit('case-1');

      expect(result.used).toBe(0);
      expect(result.warning).toBe(false);
      expect(result.blocked).toBe(false);
    });

    it('should handle zero sessionLimit (no blocking, no warning)', async () => {
      const mockSession = createSession({
        caseId: 'case-1',
        case: { id: 'case-1', accountId: 'account-1' },
      });

      const mockContract = createContract({
        accountId: 'account-1',
        status: 'active',
        sessionLimit: 0,
        sessionsUsed: 5,
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      contractRepository.findOne.mockResolvedValue(mockContract);

      const result = await service.checkSessionLimit('case-1');

      expect(result.included).toBe(0);
      expect(result.warning).toBe(false);
      expect(result.blocked).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Outlook Calendar Sync
  // ---------------------------------------------------------------------------

  describe('Outlook calendar sync — create()', () => {
    const dto: CreateSessionDto = {
      caseId: 'case-uuid',
      providerId: 'provider-uuid',
      scheduledAt: '2025-06-15T10:00:00Z',
      sessionNumber: 1,
      sessionType: 'face_to_face',
      status: 'scheduled',
    };

    it('should call syncSessionToCalendar and persist outlookEventId when provider is in org domain', async () => {
      const orgProvider = { id: 'provider-uuid', email: 'alice@powervisioneap.com' };
      const mockSession = createSession({ ...dto, scheduledAt: new Date(dto.scheduledAt) });
      const sessionWithRelations = createSession({
        ...mockSession,
        case: { employee: { firstName: 'Jane', lastName: 'Doe' } },
      });

      sessionRepository.save.mockResolvedValue(mockSession);
      providerRepository.findOne.mockResolvedValue(orgProvider);
      sessionRepository.findOne
        .mockResolvedValueOnce(null) // findById returns null initially — stub findOne per-call
        .mockResolvedValueOnce(sessionWithRelations); // relations lookup
      // Override to provide the saved session
      sessionRepository.findOne.mockResolvedValue(sessionWithRelations);
      outlookService.syncSessionToCalendar.mockResolvedValue('graph-event-id-001');

      await service.create(dto, mockActorId);

      expect(outlookService.syncSessionToCalendar).toHaveBeenCalledWith(
        expect.objectContaining({
          providerEmail: 'alice@powervisioneap.com',
          mode: 'face_to_face',
        }),
        expect.any(String),
      );
      // outlookEventId saved in second save call
      expect(sessionRepository.save).toHaveBeenCalledTimes(2);
      const secondSaveArg = sessionRepository.save.mock.calls[1][0];
      expect(secondSaveArg.outlookEventId).toBe('graph-event-id-001');
    });

    it('should skip calendar sync when provider email is not in org domain', async () => {
      const externalProvider = { id: 'provider-uuid', email: 'provider@external.com' };
      const mockSession = createSession({ ...dto, scheduledAt: new Date(dto.scheduledAt) });

      sessionRepository.save.mockResolvedValue(mockSession);
      providerRepository.findOne.mockResolvedValue(externalProvider);

      await service.create(dto, mockActorId);

      expect(outlookService.syncSessionToCalendar).not.toHaveBeenCalled();
    });

    it('should skip calendar sync when session has no providerId', async () => {
      // CreateSessionDto.providerId is required — simulate by creating a session with null providerId
      const mockSession = createSession({
        caseId: 'case-uuid',
        providerId: null,
        scheduledAt: new Date(dto.scheduledAt),
      });
      sessionRepository.save.mockResolvedValue(mockSession);

      await service.create(dto, mockActorId);

      // syncCalendarEvent returns early when saved.providerId is falsy
      // (this test verifies the guard — mock returns session without providerId)
      expect(outlookService.syncSessionToCalendar).not.toHaveBeenCalled();
    });

    it('should not throw if syncSessionToCalendar returns null', async () => {
      const orgProvider = { id: 'provider-uuid', email: 'alice@powervisioneap.com' };
      const mockSession = createSession({ ...dto, scheduledAt: new Date(dto.scheduledAt) });

      sessionRepository.save.mockResolvedValue(mockSession);
      providerRepository.findOne.mockResolvedValue(orgProvider);
      sessionRepository.findOne.mockResolvedValue(mockSession);
      outlookService.syncSessionToCalendar.mockResolvedValue(null);

      await expect(service.create(dto, mockActorId)).resolves.not.toThrow();
      // Only one save — no second save when eventId is null
      expect(sessionRepository.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('Outlook calendar sync — assignProvider()', () => {
    it('should call syncSessionToCalendar and persist outlookEventId after provider assignment', async () => {
      const orgProvider = { id: 'provider-uuid', email: 'bob@powervisioneap.com' };
      const mockSession = createSession({ id: 'session-1', providerId: null });
      const updatedSession = {
        ...mockSession,
        providerId: 'provider-uuid',
        updatedBy: mockActorId,
      };
      const sessionWithRelations = createSession({
        ...updatedSession,
        case: { employee: { firstName: 'John', lastName: 'Smith' } },
      });

      sessionRepository.findOne
        .mockResolvedValueOnce(mockSession) // findById
        .mockResolvedValueOnce(sessionWithRelations); // relations lookup in syncCalendarEvent
      sessionRepository.save.mockResolvedValue(updatedSession);
      providerRepository.findOne.mockResolvedValue(orgProvider);
      outlookService.syncSessionToCalendar.mockResolvedValue('graph-event-assign-01');

      await service.assignProvider('session-1', 'provider-uuid', null, mockActorId);

      expect(outlookService.syncSessionToCalendar).toHaveBeenCalledWith(
        expect.objectContaining({ providerEmail: 'bob@powervisioneap.com' }),
        expect.any(String),
      );
      const lastSaveArg =
        sessionRepository.save.mock.calls[sessionRepository.save.mock.calls.length - 1][0];
      expect(lastSaveArg.outlookEventId).toBe('graph-event-assign-01');
    });

    it('should delete old calendar event before creating new one on re-assignment', async () => {
      // GAP-NEW-004 fix: delete must target OLD provider's mailbox, not the new one.
      const oldProvider = { id: 'old-provider-uuid', email: 'oldprovider@powervisioneap.com' };
      const newProvider = { id: 'new-provider-uuid', email: 'newprovider@powervisioneap.com' };
      const existingSession = createSession({
        id: 'session-1',
        providerId: 'old-provider-uuid',
        outlookEventId: 'old-event-reassign-99',
      });
      const updatedSession = {
        ...existingSession,
        providerId: 'new-provider-uuid',
        updatedBy: mockActorId,
        outlookEventId: 'old-event-reassign-99',
      };
      const sessionWithRelations = createSession({
        ...updatedSession,
        outlookEventId: null,
        case: { employee: { firstName: 'Alice', lastName: 'Tan' } },
      });

      sessionRepository.findOne
        .mockResolvedValueOnce(existingSession) // findById
        .mockResolvedValueOnce(sessionWithRelations); // relations lookup in syncCalendarEvent
      sessionRepository.save
        .mockResolvedValueOnce(updatedSession) // initial save with new provider
        .mockResolvedValueOnce({ ...updatedSession, outlookEventId: null }) // null-clear after delete
        .mockResolvedValueOnce({ ...updatedSession, outlookEventId: 'new-event-reassign-01' }); // persist new eventId
      providerRepository.findOne
        .mockResolvedValueOnce(oldProvider) // deleteCalendarEventByIds — must use OLD provider mailbox
        .mockResolvedValueOnce(newProvider); // syncCalendarEvent — uses NEW provider
      outlookService.deleteCalendarEvent.mockResolvedValue(undefined);
      outlookService.syncSessionToCalendar.mockResolvedValue('new-event-reassign-01');

      await service.assignProvider('session-1', 'new-provider-uuid', null, mockActorId);

      // Delete must target the OLD provider's mailbox (the event lives there)
      expect(outlookService.deleteCalendarEvent).toHaveBeenCalledWith(
        'oldprovider@powervisioneap.com',
        'old-event-reassign-99',
      );
      expect(outlookService.syncSessionToCalendar).toHaveBeenCalledWith(
        expect.objectContaining({ providerEmail: 'newprovider@powervisioneap.com' }),
        expect.any(String),
      );
      const lastSaveArg =
        sessionRepository.save.mock.calls[sessionRepository.save.mock.calls.length - 1][0];
      expect(lastSaveArg.outlookEventId).toBe('new-event-reassign-01');
    });
  });

  describe('Outlook calendar sync — reschedule()', () => {
    it('should delete old event and create new one after reschedule', async () => {
      const orgProvider = { id: 'provider-uuid', email: 'carol@powervisioneap.com' };
      const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
      const existingSession = createSession({
        id: 'session-1',
        scheduledAt: new Date(Date.now() + 25 * 60 * 60 * 1000),
        providerId: 'provider-uuid',
        outlookEventId: 'old-event-id-999',
      });
      const updatedSession = { ...existingSession, scheduledAt: new Date(futureDate) };
      const sessionWithRelations = {
        ...updatedSession,
        case: { employee: { firstName: 'X', lastName: 'Y' } },
      };

      sessionRepository.findOne
        .mockResolvedValueOnce(existingSession) // findById
        .mockResolvedValueOnce(sessionWithRelations); // relations lookup in syncCalendarEvent
      sessionRepository.save
        .mockResolvedValueOnce(updatedSession) // initial reschedule save
        .mockResolvedValueOnce(updatedSession) // deleteCalendarEvent null-clear
        .mockResolvedValueOnce(updatedSession); // persist new outlookEventId
      providerRepository.findOne.mockResolvedValue(orgProvider);
      outlookService.syncSessionToCalendar.mockResolvedValue('new-event-id-abc');

      await service.reschedule('session-1', futureDate, mockActorId);

      expect(outlookService.deleteCalendarEvent).toHaveBeenCalledWith(
        'carol@powervisioneap.com',
        'old-event-id-999',
      );
      expect(outlookService.syncSessionToCalendar).toHaveBeenCalled();
    });
  });

  describe('Outlook calendar sync — softDelete()', () => {
    it('should delete calendar event before soft-deleting session', async () => {
      const orgProvider = { id: 'provider-uuid', email: 'dave@powervisioneap.com' };
      const mockSession = createSession({
        id: 'session-1',
        providerId: 'provider-uuid',
        outlookEventId: 'event-to-delete',
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue(mockSession);
      providerRepository.findOne.mockResolvedValue(orgProvider);

      await service.softDelete('session-1', mockActorId);

      expect(outlookService.deleteCalendarEvent).toHaveBeenCalledWith(
        'dave@powervisioneap.com',
        'event-to-delete',
      );
    });

    it('should not call deleteCalendarEvent if session has no outlookEventId', async () => {
      const mockSession = createSession({
        id: 'session-1',
        providerId: 'provider-uuid',
        outlookEventId: null,
      });

      sessionRepository.findOne.mockResolvedValue(mockSession);

      await service.softDelete('session-1', mockActorId);

      expect(outlookService.deleteCalendarEvent).not.toHaveBeenCalled();
    });
  });

  describe('Outlook calendar sync — recordAttendance()', () => {
    it('should delete calendar event when attendance is cancelled', async () => {
      const orgProvider = { id: 'provider-uuid', email: 'eve@powervisioneap.com' };
      const mockSession = createSession({
        id: 'session-1',
        providerId: 'provider-uuid',
        outlookEventId: 'event-cancel-001',
      });
      const dto: RecordAttendanceDto = {
        attendance: 'cancelled',
        cancellationReason: 'Client request',
        cancelledBy: 'client',
      };

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue({
        ...mockSession,
        attendance: 'cancelled',
        status: 'cancelled',
      });
      providerRepository.findOne.mockResolvedValue(orgProvider);

      await service.recordAttendance('session-1', dto, mockActorId);

      expect(outlookService.deleteCalendarEvent).toHaveBeenCalledWith(
        'eve@powervisioneap.com',
        'event-cancel-001',
      );
    });

    it('should delete calendar event when attendance is no_show', async () => {
      const orgProvider = { id: 'provider-uuid', email: 'frank@powervisioneap.com' };
      const mockSession = createSession({
        id: 'session-1',
        providerId: 'provider-uuid',
        outlookEventId: 'event-noshow-002',
      });
      const dto: RecordAttendanceDto = { attendance: 'no_show', noShowNotes: 'No contact' };

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue({
        ...mockSession,
        attendance: 'no_show',
        status: 'no_show',
      });
      providerRepository.findOne.mockResolvedValue(orgProvider);

      await service.recordAttendance('session-1', dto, mockActorId);

      expect(outlookService.deleteCalendarEvent).toHaveBeenCalledWith(
        'frank@powervisioneap.com',
        'event-noshow-002',
      );
    });

    it('should NOT delete calendar event when attendance is completed', async () => {
      const mockSession = createSession({
        id: 'session-1',
        providerId: 'provider-uuid',
        outlookEventId: 'event-keep-003',
      });
      const dto: RecordAttendanceDto = { attendance: 'completed', duration: 60 };

      sessionRepository.findOne.mockResolvedValue(mockSession);
      sessionRepository.save.mockResolvedValue({
        ...mockSession,
        attendance: 'completed',
        status: 'completed',
      });

      await service.recordAttendance('session-1', dto, mockActorId);

      expect(outlookService.deleteCalendarEvent).not.toHaveBeenCalled();
    });
  });
});
