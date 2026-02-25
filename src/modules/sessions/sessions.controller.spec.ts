import { Test, TestingModule } from '@nestjs/testing';
import { SessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';
import { CreateSessionDto, UpdateSessionDto, CompleteSessionDto, RecordAttendanceDto } from './dto';
import { PaginatedResponseDto } from '@/common/dto';
import { Session } from '@/database/entities';
import { PermissionGuard } from '@/common/guards';

describe('SessionsController', () => {
  let controller: SessionsController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findUnscheduled: jest.Mock;
    findByCaseId: jest.Mock;
    checkSessionLimit: jest.Mock;
    findByProviderId: jest.Mock;
    getProviderSchedule: jest.Mock;
    findById: jest.Mock;
    update: jest.Mock;
    complete: jest.Mock;
    recordAttendance: jest.Mock;
    assignProvider: jest.Mock;
    softDelete: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findUnscheduled: jest.fn(),
      findByCaseId: jest.fn(),
      checkSessionLimit: jest.fn(),
      findByProviderId: jest.fn(),
      getProviderSchedule: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      complete: jest.fn(),
      recordAttendance: jest.fn(),
      assignProvider: jest.fn(),
      softDelete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SessionsController],
      providers: [{ provide: SessionsService, useValue: service }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<SessionsController>(SessionsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create with dto and actorId', async () => {
      const dto: CreateSessionDto = {
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        sessionNumber: 1,
        scheduledAt: '2024-01-15T10:00:00Z',
        sessionType: 'individual',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'session-uuid', ...dto };

      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actorId)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('findAll', () => {
    it('should call service.findAll with pagination', async () => {
      const result = new PaginatedResponseDto<Session>([], 0, 1, 20);
      service.findAll.mockResolvedValue(result);

      expect(await controller.findAll()).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(1, 20);
    });
  });

  describe('findUnscheduled', () => {
    it('should call service.findUnscheduled with pagination', async () => {
      const result = new PaginatedResponseDto<Session>([], 0, 1, 20);
      service.findUnscheduled.mockResolvedValue(result);

      expect(await controller.findUnscheduled()).toEqual(result);
      expect(service.findUnscheduled).toHaveBeenCalledWith(1, 20);
    });
  });

  describe('findByCase', () => {
    it('should call service.findByCaseId with caseId and pagination', async () => {
      const caseId = 'case-uuid';
      const result = new PaginatedResponseDto<Session>([], 0, 1, 20);
      service.findByCaseId.mockResolvedValue(result);

      expect(await controller.findByCase(caseId)).toEqual(result);
      expect(service.findByCaseId).toHaveBeenCalledWith(caseId, 1, 20);
    });
  });

  describe('checkSessionLimit', () => {
    it('should call service.checkSessionLimit with caseId', async () => {
      const caseId = 'case-uuid';
      const result = { used: 3, limit: 6, remaining: 3 };
      service.checkSessionLimit.mockResolvedValue(result as any);

      expect(await controller.checkSessionLimit(caseId)).toEqual(result);
      expect(service.checkSessionLimit).toHaveBeenCalledWith(caseId);
    });
  });

  describe('findByProvider', () => {
    it('should call service.findByProviderId with providerId and pagination', async () => {
      const providerId = 'provider-uuid';
      const result = new PaginatedResponseDto<Session>([], 0, 1, 20);
      service.findByProviderId.mockResolvedValue(result);

      expect(await controller.findByProvider(providerId)).toEqual(result);
      expect(service.findByProviderId).toHaveBeenCalledWith(providerId, 1, 20);
    });
  });

  describe('getProviderSchedule', () => {
    it('should call service.getProviderSchedule with providerId and date range', async () => {
      const providerId = 'provider-uuid';
      const start = '2024-01-01';
      const end = '2024-01-31';
      const result = [{ id: 'session-uuid' }];
      service.getProviderSchedule.mockResolvedValue(result as any);

      expect(await controller.getProviderSchedule(providerId, start, end)).toEqual(result);
      expect(service.getProviderSchedule).toHaveBeenCalledWith(providerId, start, end);
    });
  });

  describe('findById', () => {
    it('should call service.findById with id', async () => {
      const id = 'session-uuid';
      const result = { id, sessionType: 'individual' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findById(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('update', () => {
    it('should call service.update with id, dto, and actorId', async () => {
      const id = 'session-uuid';
      const dto: UpdateSessionDto = { sessionType: 'group' };
      const actorId = 'actor-uuid';
      const result = { id, sessionType: 'group' };

      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('complete', () => {
    it('should call service.complete with id, dto, and actorId', async () => {
      const id = 'session-uuid';
      const dto: CompleteSessionDto = { duration: 60, notes: 'Session completed successfully' };
      const actorId = 'actor-uuid';
      const result = { id, status: 'completed' };

      service.complete.mockResolvedValue(result as any);

      expect(await controller.complete(id, dto, actorId)).toEqual(result);
      expect(service.complete).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('recordAttendance', () => {
    it('should call service.recordAttendance with id, dto, and actorId', async () => {
      const id = 'session-uuid';
      const dto: RecordAttendanceDto = {
        attendance: 'completed',
        duration: 60,
        notes: 'Client attended',
      };
      const actorId = 'actor-uuid';
      const result = { id, status: 'completed' };

      service.recordAttendance.mockResolvedValue(result as any);

      expect(await controller.recordAttendance(id, dto, actorId)).toEqual(result);
      expect(service.recordAttendance).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('assignProvider', () => {
    it('should call service.assignProvider with id, providerId, scheduledAt, and actorId', async () => {
      const id = 'session-uuid';
      const body = { providerId: 'provider-uuid', scheduledAt: '2024-01-15T10:00:00Z' };
      const actorId = 'actor-uuid';
      const result = { id, providerId: 'provider-uuid' };

      service.assignProvider.mockResolvedValue(result as any);

      expect(await controller.assignProvider(id, body, actorId)).toEqual(result);
      expect(service.assignProvider).toHaveBeenCalledWith(
        id,
        'provider-uuid',
        '2024-01-15T10:00:00Z',
        actorId,
      );
    });

    it('should use null for scheduledAt when not provided', async () => {
      const id = 'session-uuid';
      const body = { providerId: 'provider-uuid' };
      const actorId = 'actor-uuid';
      const result = { id, providerId: 'provider-uuid' };

      service.assignProvider.mockResolvedValue(result as any);

      expect(await controller.assignProvider(id, body, actorId)).toEqual(result);
      expect(service.assignProvider).toHaveBeenCalledWith(id, 'provider-uuid', null, actorId);
    });
  });

  describe('remove', () => {
    it('should call service.softDelete with id and actorId', async () => {
      const id = 'session-uuid';
      const actorId = 'actor-uuid';

      service.softDelete.mockResolvedValue(undefined);

      expect(await controller.remove(id, actorId)).toEqual({
        message: 'Session deleted successfully',
      });
      expect(service.softDelete).toHaveBeenCalledWith(id, actorId);
    });
  });
});
