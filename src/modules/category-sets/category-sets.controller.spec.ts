import { Test, TestingModule } from '@nestjs/testing';
import { CategorySetsController } from './category-sets.controller';
import { CategorySetsService } from './category-sets.service';
import { PermissionGuard } from '@/common/guards';

describe('CategorySetsController', () => {
  let controller: CategorySetsController;
  let service: {
    findAll: jest.Mock;
    findById: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      findAll: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CategorySetsController],
      providers: [{ provide: CategorySetsService, useValue: service }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<CategorySetsController>(CategorySetsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should return all category sets', async () => {
      const result = [
        { id: 'set-1', name: 'Issue Categories' },
        { id: 'set-2', name: 'Resolution Status' },
      ];
      service.findAll.mockResolvedValue(result as any);

      expect(await controller.findAll()).toEqual(result);
      expect(service.findAll).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should return category set by ID', async () => {
      const id = 'set-uuid';
      const result = { id, name: 'Issue Categories', code: 'ISSUE_CAT' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findOne(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('create', () => {
    it('should create category set', async () => {
      const dto = {
        name: 'Issue Categories',
        code: 'ISSUE_CAT',
        description: 'Categories for case issues',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'set-uuid', ...dto };
      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actorId)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('update', () => {
    it('should update category set', async () => {
      const id = 'set-uuid';
      const dto = {
        name: 'Updated Name',
        description: 'Updated description',
      };
      const actorId = 'actor-uuid';
      const result = { id, ...dto };
      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('remove', () => {
    it('should soft delete category set', async () => {
      const id = 'set-uuid';
      const actorId = 'actor-uuid';
      service.remove.mockResolvedValue(undefined);

      await controller.remove(id, actorId);

      expect(service.remove).toHaveBeenCalledWith(id, actorId);
    });
  });
});
