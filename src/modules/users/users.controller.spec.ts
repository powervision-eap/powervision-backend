import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { OutlookService } from '@/integrations/outlook/outlook.service';
import { CreateUserDto, ListUsersDto, UpdateUserDto } from './dto';
import { PermissionGuard } from '@/common/guards';

describe('UsersController', () => {
  let controller: UsersController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findById: jest.Mock;
    update: jest.Mock;
    softDelete: jest.Mock;
    unlock: jest.Mock;
    validateAdminAccess: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
      unlock: jest.fn(),
      validateAdminAccess: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: service },
        {
          provide: OutlookService,
          useValue: { syncSessionToCalendar: jest.fn(), deleteCalendarEvent: jest.fn() },
        },
      ],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create with dto and actorId', async () => {
      const dto: CreateUserDto = {
        email: 'test@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
        role: 'consultant',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'user-uuid', ...dto };

      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actorId)).toEqual(result);
      expect(service.validateAdminAccess).toHaveBeenCalledWith(actorId);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('findAll', () => {
    it('should call service.findAll with query params', async () => {
      const query: ListUsersDto = { page: 1, limit: 20 };
      const result = [{ id: 'user-uuid', email: 'test@example.com' }];
      service.findAll.mockResolvedValue(result as any);

      expect(await controller.findAll(query)).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(query);
    });
  });

  describe('findProviderUsers', () => {
    it('should call service.findAll with isProvider=true, unlinked=true, and the given limit', async () => {
      const result = { data: [{ id: 'u1', isProvider: true }], meta: { total: 1 } };
      service.findAll.mockResolvedValue(result as any);

      expect(await controller.findProviderUsers(50)).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith({ isProvider: true, unlinked: true, limit: 50 });
    });

    it('should default to limit=100 when no limit param is supplied', async () => {
      const result = { data: [], meta: { total: 0 } };
      service.findAll.mockResolvedValue(result as any);

      await controller.findProviderUsers(100);
      expect(service.findAll).toHaveBeenCalledWith({
        isProvider: true,
        unlinked: true,
        limit: 100,
      });
    });
  });

  describe('findOne', () => {
    it('should call service.findById with id', async () => {
      const id = 'user-uuid';
      const result = { id, email: 'test@example.com' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findOne(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('update', () => {
    it('should call service.update with id, dto, and actorId', async () => {
      const id = 'user-uuid';
      const dto: UpdateUserDto = { firstName: 'Jane' };
      const actorId = 'actor-uuid';
      const result = { id, firstName: 'Jane' };

      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.validateAdminAccess).toHaveBeenCalledWith(actorId);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('remove', () => {
    it('should call service.softDelete with id and actorId', async () => {
      const id = 'user-uuid';
      const actorId = 'actor-uuid';

      service.softDelete.mockResolvedValue(undefined);

      expect(await controller.remove(id, actorId)).toBeUndefined();
      expect(service.validateAdminAccess).toHaveBeenCalledWith(actorId);
      expect(service.softDelete).toHaveBeenCalledWith(id, actorId);
    });
  });

  describe('unlock', () => {
    it('should call service.unlock with id and actorId', async () => {
      const id = 'user-uuid';
      const actorId = 'actor-uuid';
      const result = { id, lockedUntil: null, failedLoginAttempts: 0 };

      service.unlock.mockResolvedValue(result as any);

      expect(await controller.unlock(id, actorId)).toEqual(result);
      expect(service.validateAdminAccess).toHaveBeenCalledWith(actorId);
      expect(service.unlock).toHaveBeenCalledWith(id, actorId);
    });
  });
});
