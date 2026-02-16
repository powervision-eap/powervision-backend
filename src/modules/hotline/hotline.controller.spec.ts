import { Test, TestingModule } from '@nestjs/testing';
import { HotlineController } from './hotline.controller';
import { HotlineService } from './hotline.service';
import {
  CreateHotlineLogDto,
  UpdateHotlineLogDto,
  QuickRegisterDto,
  BookSessionDto,
  LinkCaseDto,
} from './dto';
import { PaginatedResponseDto } from '@/common/dto';
import { HotlineLog } from '@/database/entities';

describe('HotlineController', () => {
  let controller: HotlineController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    lookupEmployee: jest.Mock;
    getLateLogs: jest.Mock;
    getCallHistory: jest.Mock;
    findByAccountId: jest.Mock;
    findById: jest.Mock;
    quickRegister: jest.Mock;
    linkCase: jest.Mock;
    bookSession: jest.Mock;
    update: jest.Mock;
    softDelete: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      lookupEmployee: jest.fn(),
      getLateLogs: jest.fn(),
      getCallHistory: jest.fn(),
      findByAccountId: jest.fn(),
      findById: jest.fn(),
      quickRegister: jest.fn(),
      linkCase: jest.fn(),
      bookSession: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HotlineController],
      providers: [{ provide: HotlineService, useValue: service }],
    }).compile();

    controller = module.get<HotlineController>(HotlineController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create with dto and actorId', async () => {
      const dto: CreateHotlineLogDto = {
        accountId: 'account-uuid',
        callerName: 'John Doe',
        callerPhone: '1234567890',
        callType: 'information',
        summary: 'Employee inquired about EAP services',
        receivedBy: 'user-uuid',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'hotline-uuid', ...dto };

      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actorId)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('findAll', () => {
    it('should call service.findAll with pagination', async () => {
      const result = new PaginatedResponseDto<HotlineLog>([], 0, 1, 20);
      service.findAll.mockResolvedValue(result);

      expect(await controller.findAll()).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(1, 20);
    });
  });

  describe('lookupEmployee', () => {
    it('should call service.lookupEmployee with search query', async () => {
      const search = 'John Doe';
      const result = [{ id: 'employee-uuid', firstName: 'John', lastName: 'Doe' }];
      service.lookupEmployee.mockResolvedValue(result as any);

      expect(await controller.lookupEmployee(search)).toEqual(result);
      expect(service.lookupEmployee).toHaveBeenCalledWith(search);
    });
  });

  describe('getLateLogs', () => {
    it('should call service.getLateLogs with pagination', async () => {
      const result = new PaginatedResponseDto<HotlineLog>([], 0, 1, 20);
      service.getLateLogs.mockResolvedValue(result);

      expect(await controller.getLateLogs()).toEqual(result);
      expect(service.getLateLogs).toHaveBeenCalledWith(1, 20);
    });
  });

  describe('getCallHistory', () => {
    it('should call service.getCallHistory with employeeId and pagination', async () => {
      const employeeId = 'employee-uuid';
      const result = new PaginatedResponseDto<HotlineLog>([], 0, 1, 20);
      service.getCallHistory.mockResolvedValue(result);

      expect(await controller.getCallHistory(employeeId)).toEqual(result);
      expect(service.getCallHistory).toHaveBeenCalledWith(employeeId, 1, 20);
    });
  });

  describe('findByAccount', () => {
    it('should call service.findByAccountId with accountId and pagination', async () => {
      const accountId = 'account-uuid';
      const result = new PaginatedResponseDto<HotlineLog>([], 0, 1, 20);
      service.findByAccountId.mockResolvedValue(result);

      expect(await controller.findByAccount(accountId)).toEqual(result);
      expect(service.findByAccountId).toHaveBeenCalledWith(accountId, 1, 20);
    });
  });

  describe('findById', () => {
    it('should call service.findById with id', async () => {
      const id = 'hotline-uuid';
      const result = { id, callType: 'inquiry' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findById(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('quickRegister', () => {
    it('should call service.quickRegister with dto and actorId', async () => {
      const dto: QuickRegisterDto = {
        accountId: 'account-uuid',
        firstName: 'John',
        lastName: 'Doe',
        employeeNumber: 'EMP001',
        email: 'john@example.com',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'employee-uuid', ...dto };

      service.quickRegister.mockResolvedValue(result as any);

      expect(await controller.quickRegister(dto, actorId)).toEqual(result);
      expect(service.quickRegister).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('linkCase', () => {
    it('should call service.linkCase with hotlineId, caseId, and actorId', async () => {
      const id = 'hotline-uuid';
      const dto: LinkCaseDto = { caseId: 'case-uuid' };
      const actorId = 'actor-uuid';
      const result = { id, caseId: 'case-uuid' };

      service.linkCase.mockResolvedValue(result as any);

      expect(await controller.linkCase(id, dto, actorId)).toEqual(result);
      expect(service.linkCase).toHaveBeenCalledWith(id, 'case-uuid', actorId);
    });
  });

  describe('bookSession', () => {
    it('should call service.bookSession with hotlineId, dto, and actorId', async () => {
      const id = 'hotline-uuid';
      const dto: BookSessionDto = {
        caseId: 'case-uuid',
        providerId: 'provider-uuid',
        scheduledAt: '2024-01-15T10:00:00Z',
        sessionType: 'individual',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'session-uuid', ...dto };

      service.bookSession.mockResolvedValue(result as any);

      expect(await controller.bookSession(id, dto, actorId)).toEqual(result);
      expect(service.bookSession).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('update', () => {
    it('should call service.update with id, dto, and actorId', async () => {
      const id = 'hotline-uuid';
      const dto: UpdateHotlineLogDto = { callType: 'crisis' };
      const actorId = 'actor-uuid';
      const result = { id, callType: 'crisis' };

      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('remove', () => {
    it('should call service.softDelete with id and actorId', async () => {
      const id = 'hotline-uuid';
      const actorId = 'actor-uuid';

      service.softDelete.mockResolvedValue(undefined);

      expect(await controller.remove(id, actorId)).toEqual({
        message: 'Hotline log deleted successfully',
      });
      expect(service.softDelete).toHaveBeenCalledWith(id, actorId);
    });
  });
});
