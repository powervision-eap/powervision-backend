import { Test, TestingModule } from '@nestjs/testing';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';
import { CreateRoleDto, UpdateRoleDto, SetPermissionsDto } from './dto';
import { PermissionGuard } from '@/common/guards';

describe('RolesController', () => {
  let controller: RolesController;
  let service: {
    findAll: jest.Mock;
    findById: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
    getPermissions: jest.Mock;
    setPermissions: jest.Mock;
    getUserCount: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      findAll: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
      getPermissions: jest.fn(),
      setPermissions: jest.fn(),
      getUserCount: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [RolesController],
      providers: [{ provide: RolesService, useValue: service }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<RolesController>(RolesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should call service.findAll', async () => {
      const result = [{ id: 'role-uuid', name: 'admin' }];
      service.findAll.mockResolvedValue(result as any);

      expect(await controller.findAll()).toEqual(result);
      expect(service.findAll).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should call service.findById with id', async () => {
      const id = 'role-uuid';
      const result = { id, name: 'admin' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findOne(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('create', () => {
    it('should call service.create with dto and actorId', async () => {
      const dto: CreateRoleDto = {
        name: 'custom_role',
        displayName: 'Custom Role',
        description: 'Custom role description',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'role-uuid', ...dto };

      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actorId)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('update', () => {
    it('should call service.update with id, dto, and actorId', async () => {
      const id = 'role-uuid';
      const dto: UpdateRoleDto = { description: 'Updated description' };
      const actorId = 'actor-uuid';
      const result = { id, description: 'Updated description' };

      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('remove', () => {
    it('should call service.remove with id and actorId', async () => {
      const id = 'role-uuid';
      const actorId = 'actor-uuid';

      service.remove.mockResolvedValue(undefined);

      expect(await controller.remove(id, actorId)).toBeUndefined();
      expect(service.remove).toHaveBeenCalledWith(id, actorId);
    });
  });

  describe('getPermissions', () => {
    it('should call service.getPermissions with id', async () => {
      const id = 'role-uuid';
      const result = [{ id: 'permission-uuid', resource: 'users', action: 'read' }];
      service.getPermissions.mockResolvedValue(result as any);

      expect(await controller.getPermissions(id)).toEqual(result);
      expect(service.getPermissions).toHaveBeenCalledWith(id);
    });
  });

  describe('setPermissions', () => {
    it('should call service.setPermissions with id, dto, and actorId', async () => {
      const id = 'role-uuid';
      const dto: SetPermissionsDto = {
        permissions: [
          { module: 'user_profile', accessLevel: 'read' },
          { module: 'provider_portal', accessLevel: 'write' },
        ],
      };
      const actorId = 'actor-uuid';
      const result = [{ id: 'perm-uuid-1' }, { id: 'perm-uuid-2' }];

      service.setPermissions.mockResolvedValue(result as any);

      expect(await controller.setPermissions(id, dto, actorId)).toEqual(result);
      expect(service.setPermissions).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('getUserCount', () => {
    it('should call service.getUserCount with id and return count object', async () => {
      const id = 'role-uuid';
      const count = 42;
      service.getUserCount.mockResolvedValue(count);

      const result = await controller.getUserCount(id);

      expect(result).toEqual({ count: 42 });
      expect(service.getUserCount).toHaveBeenCalledWith(id);
    });
  });
});
