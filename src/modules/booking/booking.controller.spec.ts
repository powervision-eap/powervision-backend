import { Test, TestingModule } from '@nestjs/testing';
import { BookingController } from './booking.controller';
import { BookingService } from './booking.service';
import { CreateBookingDto, RescheduleBookingDto, CancelBookingDto, RecordConsentDto } from './dto';

describe('BookingController', () => {
  let controller: BookingController;
  let service: jest.Mocked<BookingService>;

  const mockAvailableSlots = {
    date: '2026-03-15',
    providerId: 'provider-uuid',
    slots: [
      { startTime: '09:00', endTime: '10:00', available: true },
      { startTime: '10:00', endTime: '11:00', available: true },
    ],
  } as any;

  const mockBooking = {
    id: 'booking-uuid',
    caseId: 'case-uuid',
    case: null,
    providerId: 'provider-uuid',
    provider: null,
    sessionNumber: 1,
    scheduledAt: new Date('2026-03-15T09:00:00Z'),
    completedAt: null,
    duration: null,
    notes: 'First session',
    status: 'scheduled',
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

  beforeEach(async () => {
    const mockService = {
      getAvailableSlots: jest.fn(),
      getMyBookings: jest.fn(),
      createBooking: jest.fn(),
      reschedule: jest.fn(),
      cancel: jest.fn(),
      getServices: jest.fn(),
      getCounselors: jest.fn(),
      getPastSessions: jest.fn(),
      getSessionById: jest.fn(),
      recordConsent: jest.fn(),
      getConsentStatus: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [BookingController],
      providers: [{ provide: BookingService, useValue: mockService }],
    }).compile();

    controller = module.get<BookingController>(BookingController);
    service = module.get(BookingService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getServices', () => {
    it('should return available services for the employee', async () => {
      const services = [
        {
          id: 'sc-1',
          code: 'COUNSEL',
          name: 'Counseling',
          description: 'Individual counseling',
          category: 'therapy',
          mode: 'face_to_face',
          sessionsIncludedEmployee: 6,
          sessionsIncludedDependent: 0,
        },
      ];
      service.getServices.mockResolvedValue(services);

      const result = await controller.getServices('employee-uuid');

      expect(result).toEqual(services);
      expect(service.getServices).toHaveBeenCalledWith('employee-uuid');
    });
  });

  describe('getCounselors', () => {
    it('should return counselors without filter', async () => {
      const counselors = [
        {
          id: 'p-1',
          firstName: 'Jane',
          lastName: 'Doe',
          specializations: ['Anxiety'],
          credentials: 'PhD',
          photoUrl: null,
          bio: null,
        },
      ];
      service.getCounselors.mockResolvedValue(counselors);

      const result = await controller.getCounselors();

      expect(result).toEqual(counselors);
      expect(service.getCounselors).toHaveBeenCalledWith(undefined);
    });

    it('should pass serviceCode filter', async () => {
      service.getCounselors.mockResolvedValue([]);

      await controller.getCounselors('COUNSEL');

      expect(service.getCounselors).toHaveBeenCalledWith('COUNSEL');
    });
  });

  describe('getPastSessions', () => {
    it('should return past sessions for the employee', async () => {
      const pastSessions = [{ ...mockBooking, status: 'completed' }];
      service.getPastSessions.mockResolvedValue(pastSessions);

      const result = await controller.getPastSessions('employee-uuid');

      expect(result).toEqual(pastSessions);
      expect(service.getPastSessions).toHaveBeenCalledWith('employee-uuid');
    });
  });

  describe('getSessionById', () => {
    it('should return session details by ID', async () => {
      const sessionDetail = {
        id: 'session-1',
        sessionNumber: 1,
        scheduledAt: new Date('2026-03-15T09:00:00Z'),
        completedAt: null,
        duration: null,
        status: 'scheduled',
        sessionType: 'face_to_face',
        attendance: null,
        followUpRequired: false,
        followUpNotes: null,
        cancellationReason: null,
        cancelledBy: null,
        provider: {
          id: 'prov-1',
          firstName: 'Jane',
          lastName: 'Doe',
          specializations: null,
          credentials: null,
          photoUrl: null,
        },
        case: { id: 'case-1', caseNumber: 'CASE-001', status: 'open' },
      };
      service.getSessionById.mockResolvedValue(sessionDetail);

      const result = await controller.getSessionById('session-1', 'employee-uuid');

      expect(result).toEqual(sessionDetail);
      expect(service.getSessionById).toHaveBeenCalledWith('session-1', 'employee-uuid');
    });
  });

  describe('recordConsent', () => {
    it('should record consent', async () => {
      const dto: RecordConsentDto = { version: '1.0', consentText: 'I agree...', isAccepted: true };
      const consent = {
        id: 'consent-1',
        ...dto,
        employeeId: 'employee-uuid',
        acceptedAt: new Date(),
        ipAddress: '127.0.0.1',
        createdBy: 'employee-uuid',
        createdAt: new Date(),
        updatedAt: new Date(),
        updatedBy: null,
        deletedAt: null,
        employee: null,
      } as any;
      service.recordConsent.mockResolvedValue(consent);

      const result = await controller.recordConsent('employee-uuid', dto, '127.0.0.1');

      expect(result).toEqual(consent);
      expect(service.recordConsent).toHaveBeenCalledWith('employee-uuid', dto, '127.0.0.1');
    });
  });

  describe('getConsentStatus', () => {
    it('should return consent status', async () => {
      const status = {
        hasConsented: true,
        latestConsent: {
          id: 'c-1',
          version: '1.0',
          isAccepted: true,
          acceptedAt: new Date(),
          createdAt: new Date(),
        },
      };
      service.getConsentStatus.mockResolvedValue(status);

      const result = await controller.getConsentStatus('employee-uuid');

      expect(result).toEqual(status);
      expect(service.getConsentStatus).toHaveBeenCalledWith('employee-uuid');
    });
  });

  describe('getAvailableSlots', () => {
    it('should return available slots for a provider on a date', async () => {
      service.getAvailableSlots.mockResolvedValue(mockAvailableSlots);

      const result = await controller.getAvailableSlots('provider-uuid', '2026-03-15');

      expect(result).toEqual(mockAvailableSlots);
      expect(service.getAvailableSlots).toHaveBeenCalledWith('provider-uuid', '2026-03-15');
    });
  });

  describe('getMyBookings', () => {
    it('should return all bookings for the current employee', async () => {
      const bookings = [mockBooking];
      service.getMyBookings.mockResolvedValue(bookings);

      const result = await controller.getMyBookings('employee-uuid');

      expect(result).toEqual(bookings);
      expect(service.getMyBookings).toHaveBeenCalledWith('employee-uuid');
    });
  });

  describe('createBooking', () => {
    it('should create a new booking', async () => {
      const dto: CreateBookingDto = {
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        scheduledAt: '2026-03-15T09:00:00Z',
        sessionType: 'counseling',
      };

      service.createBooking.mockResolvedValue(mockBooking);

      const result = await controller.createBooking('employee-uuid', dto);

      expect(result).toEqual(mockBooking);
      expect(service.createBooking).toHaveBeenCalledWith('employee-uuid', dto);
    });
  });

  describe('reschedule', () => {
    it('should reschedule a booking', async () => {
      const dto: RescheduleBookingDto = {
        newScheduledAt: '2026-03-20T14:00:00Z',
        reason: 'Schedule conflict',
      };

      const rescheduledResult = {
        rescheduled: { ...mockBooking, scheduledAt: new Date(dto.newScheduledAt) },
        isLateReschedule: false,
      };
      service.reschedule.mockResolvedValue(rescheduledResult);

      const result = await controller.reschedule('booking-uuid', 'employee-uuid', dto);

      expect(result).toEqual(rescheduledResult);
      expect(service.reschedule).toHaveBeenCalledWith('booking-uuid', 'employee-uuid', dto);
    });
  });

  describe('cancel', () => {
    it('should cancel a booking', async () => {
      const dto: CancelBookingDto = {
        reason: 'Schedule conflict',
      };

      const cancelledBooking = { ...mockBooking, status: 'cancelled' };
      service.cancel.mockResolvedValue(cancelledBooking);

      const result = await controller.cancel('booking-uuid', 'employee-uuid', dto);

      expect(result).toEqual(cancelledBooking);
      expect(service.cancel).toHaveBeenCalledWith('booking-uuid', 'employee-uuid', dto);
    });
  });
});
