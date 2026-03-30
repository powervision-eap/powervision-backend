import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { BookingService } from './booking.service';
import {
  Session,
  Case,
  Provider,
  ProviderAvailability,
  Contract,
  DataPrivacyConsent,
  ProgramScope,
  Employee,
} from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import {
  createMockRepository,
  createMockAuditService,
  createMockQueue,
} from '../../../test/utils/test-helpers';
import {
  createCase,
  createSession,
  createProvider,
  createContract,
} from '../../../test/utils/fixtures';

describe('BookingService', () => {
  let service: BookingService;
  let sessionRepo: ReturnType<typeof createMockRepository>;
  let caseRepo: ReturnType<typeof createMockRepository>;
  let providerRepo: ReturnType<typeof createMockRepository>;
  let availabilityRepo: ReturnType<typeof createMockRepository>;
  let contractRepo: ReturnType<typeof createMockRepository>;
  let consentRepo: ReturnType<typeof createMockRepository>;
  let programScopeRepo: ReturnType<typeof createMockRepository>;
  let employeeRepo: ReturnType<typeof createMockRepository>;
  let notificationQueue: ReturnType<typeof createMockQueue>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    sessionRepo = createMockRepository();
    caseRepo = createMockRepository();
    providerRepo = createMockRepository();
    availabilityRepo = createMockRepository();
    contractRepo = createMockRepository();
    consentRepo = createMockRepository();
    programScopeRepo = createMockRepository();
    employeeRepo = createMockRepository();
    notificationQueue = createMockQueue();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingService,
        { provide: getRepositoryToken(Session), useValue: sessionRepo },
        { provide: getRepositoryToken(Case), useValue: caseRepo },
        { provide: getRepositoryToken(Provider), useValue: providerRepo },
        { provide: getRepositoryToken(ProviderAvailability), useValue: availabilityRepo },
        { provide: getRepositoryToken(Contract), useValue: contractRepo },
        { provide: getRepositoryToken(DataPrivacyConsent), useValue: consentRepo },
        { provide: getRepositoryToken(ProgramScope), useValue: programScopeRepo },
        { provide: getRepositoryToken(Employee), useValue: employeeRepo },
        { provide: getQueueToken('notification'), useValue: notificationQueue },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<BookingService>(BookingService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getAvailableSlots', () => {
    it('should return available slots for a provider on a date', async () => {
      const provider = createProvider({ id: 'prov-1' });
      providerRepo.findOne.mockResolvedValue(provider);

      availabilityRepo.find
        .mockResolvedValueOnce([
          {
            providerId: 'prov-1',
            dayOfWeek: 1,
            startTime: '09:00',
            endTime: '12:00',
            isRecurring: true,
            isBlocked: false,
          },
        ])
        .mockResolvedValueOnce([]); // no blocked dates

      sessionRepo.find.mockResolvedValue([]); // no existing sessions

      const result = await service.getAvailableSlots('prov-1', '2025-06-16'); // Monday

      expect(result.date).toBe('2025-06-16');
      expect(result.slots).toHaveLength(3); // 09, 10, 11
      expect(result.slots.every((s: any) => s.available)).toBe(true);
    });

    it('should mark booked slots as unavailable', async () => {
      const provider = createProvider({ id: 'prov-1' });
      providerRepo.findOne.mockResolvedValue(provider);

      availabilityRepo.find
        .mockResolvedValueOnce([
          {
            providerId: 'prov-1',
            dayOfWeek: 1,
            startTime: '09:00',
            endTime: '11:00',
            isRecurring: true,
            isBlocked: false,
          },
        ])
        .mockResolvedValueOnce([]);

      sessionRepo.find.mockResolvedValue([
        createSession({ scheduledAt: new Date('2025-06-16T09:00:00Z'), status: 'scheduled' }),
      ]);

      const result = await service.getAvailableSlots('prov-1', '2025-06-16');

      expect(result.slots).toHaveLength(2);
      const unavailableSlot = result.slots.find((s: any) => !s.available);
      expect(unavailableSlot).toBeDefined();
    });

    it('should throw NotFoundException if provider not found', async () => {
      providerRepo.findOne.mockResolvedValue(null);

      await expect(service.getAvailableSlots('missing', '2025-06-16')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should return empty slots if provider is blocked on that date', async () => {
      const provider = createProvider({ id: 'prov-1' });
      providerRepo.findOne.mockResolvedValue(provider);

      availabilityRepo.find.mockResolvedValueOnce([]).mockResolvedValueOnce([{ isBlocked: true }]); // blocked

      const result = await service.getAvailableSlots('prov-1', '2025-06-16');
      expect(result.slots).toHaveLength(0);
    });
  });

  describe('createBooking', () => {
    const bookingDto = {
      caseId: 'case-1',
      providerId: 'prov-1',
      scheduledAt: '2025-06-16T10:00:00Z',
    };

    it('should create a booking successfully', async () => {
      const caseEntity = createCase({ id: 'case-1', employeeId: 'emp-1', accountId: 'acct-1' });
      caseRepo.findOne.mockResolvedValue(caseEntity);
      consentRepo.findOne.mockResolvedValue({ isAccepted: true });
      contractRepo.findOne.mockResolvedValue(
        createContract({ sessionLimit: 10, accountId: 'acct-1' }),
      );
      sessionRepo.count.mockResolvedValue(2); // 2 sessions used
      providerRepo.findOne.mockResolvedValue(createProvider({ id: 'prov-1' }));
      sessionRepo.findOne.mockResolvedValue(null); // no previous session
      sessionRepo.save.mockResolvedValue(createSession({ id: 'new-session', caseId: 'case-1' }));

      const result = await service.createBooking('emp-1', bookingDto);

      expect(result).toBeDefined();
      expect(notificationQueue.add).toHaveBeenCalledWith(
        'booking-confirmation',
        expect.objectContaining({ employeeId: 'emp-1' }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREATE', entityType: 'session' }),
      );
    });

    it('should throw NotFoundException if case not found', async () => {
      caseRepo.findOne.mockResolvedValue(null);

      await expect(service.createBooking('emp-1', bookingDto)).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if no consent', async () => {
      caseRepo.findOne.mockResolvedValue(createCase({ employeeId: 'emp-1' }));
      consentRepo.findOne.mockResolvedValue(null);

      await expect(service.createBooking('emp-1', bookingDto)).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if session limit reached', async () => {
      caseRepo.findOne.mockResolvedValue(createCase({ employeeId: 'emp-1', accountId: 'acct-1' }));
      consentRepo.findOne.mockResolvedValue({ isAccepted: true });
      contractRepo.findOne.mockResolvedValue(createContract({ sessionLimit: 5 }));
      sessionRepo.count.mockResolvedValue(5); // limit reached

      await expect(service.createBooking('emp-1', bookingDto)).rejects.toThrow(BadRequestException);
    });

    it('should allow booking when contract has null sessionLimit (unlimited)', async () => {
      const caseEntity = createCase({ id: 'case-1', employeeId: 'emp-1', accountId: 'acct-1' });
      caseRepo.findOne.mockResolvedValue(caseEntity);
      consentRepo.findOne.mockResolvedValue({ isAccepted: true });
      contractRepo.findOne.mockResolvedValue(
        createContract({ sessionLimit: null, accountId: 'acct-1' }),
      );
      sessionRepo.count.mockResolvedValue(100);
      providerRepo.findOne.mockResolvedValue(createProvider({ id: 'prov-1' }));
      sessionRepo.findOne.mockResolvedValue(null);
      sessionRepo.save.mockResolvedValue(createSession({ id: 'new-session', caseId: 'case-1' }));

      const result = await service.createBooking('emp-1', bookingDto);

      expect(result).toBeDefined();
    });
  });

  describe('cancel', () => {
    it('should cancel a booking and notify', async () => {
      const session = createSession({
        id: 'session-1',
        status: 'scheduled',
        case: createCase({ employeeId: 'emp-1' }),
      });
      sessionRepo.findOne.mockResolvedValue(session);
      sessionRepo.save.mockImplementation((s) => Promise.resolve(s));

      const result = await service.cancel('session-1', 'emp-1', { reason: 'Scheduling conflict' });

      expect(result.status).toBe('cancelled');
      expect(result.cancelledBy).toBe('client');
      expect(notificationQueue.add).toHaveBeenCalledWith(
        'booking-cancelled',
        expect.objectContaining({ sessionId: 'session-1' }),
      );
    });

    it('should throw NotFoundException if session not found or wrong employee', async () => {
      sessionRepo.findOne.mockResolvedValue(null);

      await expect(service.cancel('missing', 'emp-1', { reason: 'test' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getMyBookings', () => {
    it('should return empty array if employee has no cases', async () => {
      caseRepo.find.mockResolvedValue([]);

      const result = await service.getMyBookings('emp-no-cases');
      expect(result).toEqual([]);
    });

    it('should return sessions for employee with cases', async () => {
      const cases = [
        createCase({ id: 'case-1', employeeId: 'emp-1' }),
        createCase({ id: 'case-2', employeeId: 'emp-1' }),
      ];
      const sessions = [
        createSession({ id: 'session-1', caseId: 'case-1' }),
        createSession({ id: 'session-2', caseId: 'case-2' }),
      ];

      caseRepo.find.mockResolvedValue(cases);

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getOne: jest.fn(),
        getCount: jest.fn(),
        getMany: jest.fn().mockResolvedValue(sessions),
        getManyAndCount: jest.fn(),
      };
      sessionRepo.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getMyBookings('emp-1');

      expect(result).toHaveLength(2);
      expect(queryBuilder.where).toHaveBeenCalledWith('session.case_id IN (:...caseIds)', {
        caseIds: ['case-1', 'case-2'],
      });
    });
  });

  describe('reschedule', () => {
    const rescheduleDto = {
      newScheduledAt: '2025-06-20T10:00:00Z',
      reason: 'Scheduling conflict',
    };

    it('should reschedule a session successfully', async () => {
      const session = createSession({
        id: 'session-1',
        status: 'scheduled',
        scheduledAt: new Date('2025-06-16T10:00:00Z'),
        caseId: 'case-1',
        providerId: 'prov-1',
        sessionNumber: 1,
        sessionType: 'face_to_face',
        case: createCase({ employeeId: 'emp-1' }),
      });
      sessionRepo.findOne.mockResolvedValue(session);
      sessionRepo.save.mockImplementation((s) => Promise.resolve(s));

      const result = await service.reschedule('session-1', 'emp-1', rescheduleDto);

      expect(result.rescheduled).toBeDefined();
      expect(result.rescheduled.scheduledAt).toEqual(new Date('2025-06-20T10:00:00Z'));
      expect(result.isLateReschedule).toBeDefined();
      expect(sessionRepo.save).toHaveBeenCalledTimes(3); // update old session, create new, update old to cancelled
      expect(notificationQueue.add).toHaveBeenCalledWith(
        'booking-rescheduled',
        expect.objectContaining({ sessionId: result.rescheduled.id }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UPDATE', entityType: 'session' }),
      );
    });

    it('should reschedule with null reason when reason is not provided', async () => {
      const session = createSession({
        id: 'session-noreason',
        status: 'scheduled',
        scheduledAt: new Date('2025-06-16T10:00:00Z'),
        caseId: 'case-1',
        providerId: 'prov-1',
        sessionNumber: 1,
        sessionType: 'face_to_face',
        case: createCase({ employeeId: 'emp-1' }),
      });
      sessionRepo.findOne.mockResolvedValue(session);
      sessionRepo.save.mockImplementation((s) => Promise.resolve(s));

      const result = await service.reschedule('session-noreason', 'emp-1', {
        newScheduledAt: '2025-06-20T10:00:00Z',
      });

      expect(result.rescheduled).toBeDefined();
      // Verify the old session had cancellationReason set to null (reason || null)
      const firstSaveCall = sessionRepo.save.mock.calls[0][0];
      expect(firstSaveCall.cancellationReason).toBeNull();
    });

    it('should detect late reschedule (less than 24 hours)', async () => {
      const tomorrowAt9am = new Date(Date.now() + 12 * 60 * 60 * 1000); // 12 hours from now
      const session = createSession({
        id: 'session-1',
        status: 'scheduled',
        scheduledAt: tomorrowAt9am,
        case: createCase({ employeeId: 'emp-1' }),
      });
      sessionRepo.findOne.mockResolvedValue(session);
      sessionRepo.save.mockImplementation((s) => Promise.resolve(s));

      const result = await service.reschedule('session-1', 'emp-1', rescheduleDto);

      expect(result.isLateReschedule).toBe(true);
      expect(notificationQueue.add).toHaveBeenCalledWith(
        'booking-rescheduled',
        expect.objectContaining({ isLateReschedule: true }),
      );
    });

    it('should throw NotFoundException if session not found', async () => {
      sessionRepo.findOne.mockResolvedValue(null);

      await expect(service.reschedule('missing', 'emp-1', rescheduleDto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException if session belongs to different employee', async () => {
      const session = createSession({
        id: 'session-1',
        status: 'scheduled',
        case: createCase({ employeeId: 'other-emp' }),
      });
      sessionRepo.findOne.mockResolvedValue(session);

      await expect(service.reschedule('session-1', 'emp-1', rescheduleDto)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createBooking - provider not found', () => {
    const bookingDto = {
      caseId: 'case-1',
      providerId: 'prov-missing',
      scheduledAt: '2025-06-16T10:00:00Z',
    };

    it('should throw NotFoundException if provider not found', async () => {
      const caseEntity = createCase({ id: 'case-1', employeeId: 'emp-1', accountId: 'acct-1' });
      caseRepo.findOne.mockResolvedValue(caseEntity);
      consentRepo.findOne.mockResolvedValue({ isAccepted: true });
      contractRepo.findOne.mockResolvedValue(createContract({ sessionLimit: 10 }));
      sessionRepo.count.mockResolvedValue(2);
      providerRepo.findOne.mockResolvedValue(null); // Provider not found

      await expect(service.createBooking('emp-1', bookingDto)).rejects.toThrow(NotFoundException);
    });
  });

  // ──────────────────────────────────────────────
  // Tests for new endpoints
  // ──────────────────────────────────────────────

  describe('getServices', () => {
    it('should return services available under the employee account contract', async () => {
      employeeRepo.findOne.mockResolvedValue({ id: 'emp-1', accountId: 'acct-1' });
      contractRepo.findOne.mockResolvedValue({
        id: 'contract-1',
        accountId: 'acct-1',
        status: 'active',
      });
      programScopeRepo.find.mockResolvedValue([
        {
          contractId: 'contract-1',
          isActive: true,
          mode: 'face_to_face',
          sessionsIncludedEmployee: 6,
          sessionsIncludedDependent: 0,
          serviceCode: {
            id: 'sc-1',
            code: 'COUNSEL',
            name: 'Counseling',
            description: 'Individual counseling',
            category: 'therapy',
            isActive: true,
          },
        },
        {
          contractId: 'contract-1',
          isActive: true,
          mode: 'virtual',
          sessionsIncludedEmployee: 3,
          sessionsIncludedDependent: 0,
          serviceCode: {
            id: 'sc-2',
            code: 'GROUP',
            name: 'Group Therapy',
            description: null,
            category: 'therapy',
            isActive: true,
          },
        },
      ]);

      const result = await service.getServices('emp-1');

      expect(result).toHaveLength(2);
      expect(result[0].code).toBe('COUNSEL');
      expect(result[0].mode).toBe('face_to_face');
      expect(result[1].code).toBe('GROUP');
    });

    it('should return empty array if no active contract', async () => {
      employeeRepo.findOne.mockResolvedValue({ id: 'emp-1', accountId: 'acct-1' });
      contractRepo.findOne.mockResolvedValue(null);

      const result = await service.getServices('emp-1');
      expect(result).toEqual([]);
    });

    it('should filter out inactive service codes', async () => {
      employeeRepo.findOne.mockResolvedValue({ id: 'emp-1', accountId: 'acct-1' });
      contractRepo.findOne.mockResolvedValue({ id: 'contract-1' });
      programScopeRepo.find.mockResolvedValue([
        {
          serviceCode: { id: 'sc-1', code: 'COUNSEL', name: 'Counseling', isActive: false },
          mode: 'face_to_face',
          sessionsIncludedEmployee: 6,
          sessionsIncludedDependent: 0,
        },
      ]);

      const result = await service.getServices('emp-1');
      expect(result).toHaveLength(0);
    });

    it('should throw NotFoundException if employee not found', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(service.getServices('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getCounselors', () => {
    it('should return all active providers when no service code filter', async () => {
      const queryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest
          .fn()
          .mockResolvedValue([
            createProvider({ id: 'p-1', firstName: 'Jane', lastName: 'Doe' }),
            createProvider({ id: 'p-2', firstName: 'John', lastName: 'Smith' }),
          ]),
      };
      providerRepo.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getCounselors();

      expect(result).toHaveLength(2);
      // Should not have called andWhere for serviceCode filter (only for deleted_at)
      expect(queryBuilder.andWhere).toHaveBeenCalledTimes(1); // only deleted_at
    });

    it('should filter by service code when provided', async () => {
      const queryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest
          .fn()
          .mockResolvedValue([createProvider({ id: 'p-1', specializations: 'COUNSEL,GROUP' })]),
      };
      providerRepo.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getCounselors('COUNSEL');

      expect(result).toHaveLength(1);
      expect(queryBuilder.andWhere).toHaveBeenCalledTimes(2); // deleted_at + serviceCode
    });

    it('should return mapped provider fields (no sensitive data)', async () => {
      const queryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([
          createProvider({
            id: 'p-1',
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'jane@example.com', // should NOT be in response
            phone: '555-1234', // should NOT be in response
            specializations: 'Anxiety',
            credentials: 'PhD',
            photoUrl: 'https://example.com/photo.jpg',
            bio: 'Experienced counselor',
          }),
        ]),
      };
      providerRepo.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getCounselors();

      expect(result[0]).toEqual({
        id: 'p-1',
        firstName: 'Jane',
        lastName: 'Doe',
        specializations: 'Anxiety',
        credentials: 'PhD',
        photoUrl: 'https://example.com/photo.jpg',
        bio: 'Experienced counselor',
      });
      expect(result[0]).not.toHaveProperty('email');
      expect(result[0]).not.toHaveProperty('phone');
    });
  });

  describe('getPastSessions', () => {
    it('should return completed/cancelled/no_show sessions', async () => {
      caseRepo.find.mockResolvedValue([createCase({ id: 'case-1', employeeId: 'emp-1' })]);

      const pastSessions = [
        createSession({ id: 's-1', status: 'completed' }),
        createSession({ id: 's-2', status: 'cancelled' }),
      ];

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(pastSessions),
      };
      sessionRepo.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.getPastSessions('emp-1');

      expect(result).toHaveLength(2);
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('session.status IN (:...statuses)', {
        statuses: ['completed', 'cancelled', 'no_show'],
      });
    });

    it('should return empty array if employee has no cases', async () => {
      caseRepo.find.mockResolvedValue([]);

      const result = await service.getPastSessions('emp-no-cases');
      expect(result).toEqual([]);
    });
  });

  describe('getSessionById', () => {
    it('should return session details for the employee', async () => {
      const session = {
        id: 'session-1',
        sessionNumber: 1,
        scheduledAt: new Date('2025-06-16T10:00:00Z'),
        completedAt: null,
        duration: null,
        status: 'scheduled',
        sessionType: 'face_to_face',
        attendance: null,
        followUpRequired: false,
        followUpNotes: null,
        cancellationReason: null,
        cancelledBy: null,
        provider: createProvider({ id: 'prov-1', firstName: 'Jane', lastName: 'Doe' }),
        case: createCase({ id: 'case-1', employeeId: 'emp-1', caseNumber: 'CASE-001' }),
      };
      sessionRepo.findOne.mockResolvedValue(session);

      const result = await service.getSessionById('session-1', 'emp-1');

      expect(result.id).toBe('session-1');
      expect(result.provider!.firstName).toBe('Jane');
      expect(result.case.caseNumber).toBe('CASE-001');
    });

    it('should throw NotFoundException if session not found', async () => {
      sessionRepo.findOne.mockResolvedValue(null);

      await expect(service.getSessionById('missing', 'emp-1')).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException if session belongs to different employee', async () => {
      const session = {
        id: 'session-1',
        case: createCase({ employeeId: 'other-emp' }),
        provider: createProvider(),
      };
      sessionRepo.findOne.mockResolvedValue(session);

      await expect(service.getSessionById('session-1', 'emp-1')).rejects.toThrow(NotFoundException);
    });

    it('should return null provider when session has no provider', async () => {
      const session = {
        id: 'session-1',
        sessionNumber: 1,
        scheduledAt: new Date('2025-06-16T10:00:00Z'),
        completedAt: null,
        duration: null,
        status: 'scheduled',
        sessionType: 'face_to_face',
        attendance: null,
        followUpRequired: false,
        followUpNotes: null,
        cancellationReason: null,
        cancelledBy: null,
        provider: null,
        case: createCase({ id: 'case-1', employeeId: 'emp-1', caseNumber: 'CASE-001' }),
      };
      sessionRepo.findOne.mockResolvedValue(session);

      const result = await service.getSessionById('session-1', 'emp-1');

      expect(result.provider).toBeNull();
    });
  });

  describe('recordConsent', () => {
    it('should create and save consent record', async () => {
      const consentData = {
        id: 'consent-1',
        employeeId: 'emp-1',
        version: '1.0',
        consentText: 'I agree to data processing',
        isAccepted: true,
        acceptedAt: expect.any(Date),
        ipAddress: '127.0.0.1',
        createdBy: 'emp-1',
      };
      consentRepo.create.mockReturnValue(consentData);
      consentRepo.save.mockResolvedValue(consentData);

      const result = await service.recordConsent(
        'emp-1',
        { version: '1.0', consentText: 'I agree to data processing', isAccepted: true },
        '127.0.0.1',
      );

      expect(result).toBeDefined();
      expect(consentRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          employeeId: 'emp-1',
          version: '1.0',
          isAccepted: true,
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'data_privacy_consent',
        }),
      );
    });

    it('should set acceptedAt to null when isAccepted is false', async () => {
      consentRepo.create.mockImplementation((data) => data);
      consentRepo.save.mockImplementation((data) => Promise.resolve({ id: 'c-1', ...data }));

      await service.recordConsent(
        'emp-1',
        { version: '1.0', consentText: 'I decline', isAccepted: false },
        '127.0.0.1',
      );

      expect(consentRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ acceptedAt: null, isAccepted: false }),
      );
    });
  });

  describe('getConsentStatus', () => {
    it('should return hasConsented true with latest consent', async () => {
      const consent = {
        id: 'c-1',
        version: '1.0',
        isAccepted: true,
        acceptedAt: new Date(),
        createdAt: new Date(),
      };
      consentRepo.findOne.mockResolvedValue(consent);

      const result = await service.getConsentStatus('emp-1');

      expect(result.hasConsented).toBe(true);
      expect(result.latestConsent).toBeDefined();
      expect(result.latestConsent!.version).toBe('1.0');
    });

    it('should return hasConsented false when no consent exists', async () => {
      consentRepo.findOne.mockResolvedValue(null);

      const result = await service.getConsentStatus('emp-1');

      expect(result.hasConsented).toBe(false);
      expect(result.latestConsent).toBeNull();
    });

    it('should return hasConsented false when latest consent is not accepted', async () => {
      const consent = {
        id: 'c-1',
        version: '1.0',
        isAccepted: false,
        acceptedAt: null,
        createdAt: new Date(),
      };
      consentRepo.findOne.mockResolvedValue(consent);

      const result = await service.getConsentStatus('emp-1');

      expect(result.hasConsented).toBe(false);
    });
  });
});
