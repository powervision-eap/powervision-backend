import { Test, TestingModule } from '@nestjs/testing';
import { ProblemCategoriesController } from './problem-categories.controller';
import { ProblemCategoriesService } from './problem-categories.service';
import { PermissionGuard } from '@/common/guards';
import { PaginationDto } from '@/common/dto';

describe('ProblemCategoriesController', () => {
  let controller: ProblemCategoriesController;
  let service: {
    findAll: jest.Mock;
    findById: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    softDelete: jest.Mock;
    getSubcategories: jest.Mock;
    createSubcategory: jest.Mock;
    updateSubcategory: jest.Mock;
    deleteSubcategory: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      findAll: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
      getSubcategories: jest.fn(),
      createSubcategory: jest.fn(),
      updateSubcategory: jest.fn(),
      deleteSubcategory: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProblemCategoriesController],
      providers: [{ provide: ProblemCategoriesService, useValue: service }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ProblemCategoriesController>(ProblemCategoriesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should return paginated problem categories', async () => {
      const pagination = new PaginationDto();
      pagination.page = 1;
      pagination.limit = 20;

      const result = {
        data: [
          { id: 'cat-1', code: 'PERSONAL', name: 'Personal Issues' },
          { id: 'cat-2', code: 'WORK', name: 'Work Issues' },
        ],
        meta: { total: 2, page: 1, limit: 20, totalPages: 1, hasNext: false, hasPrev: false },
      };
      service.findAll.mockResolvedValue(result as any);

      expect(await controller.findAll(pagination)).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(pagination.page, pagination.limit);
    });
  });

  describe('findOne', () => {
    it('should return problem category by ID', async () => {
      const id = 'cat-uuid';
      const result = { id, code: 'PERSONAL', name: 'Personal Issues', type: 'personal' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findOne(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('create', () => {
    it('should create a problem category', async () => {
      const dto = {
        name: 'Personal Issues',
        code: 'PERSONAL',
        type: 'personal',
        sequence: 0,
        isActive: true,
      };
      const actorId = 'actor-uuid';
      const result = { id: 'cat-uuid', ...dto };
      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actorId)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('update', () => {
    it('should update a problem category', async () => {
      const id = 'cat-uuid';
      const dto = { name: 'Updated Personal Issues', sequence: 1 };
      const actorId = 'actor-uuid';
      const result = { id, code: 'PERSONAL', ...dto };
      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('remove', () => {
    it('should soft delete a problem category', async () => {
      const id = 'cat-uuid';
      const actorId = 'actor-uuid';
      service.softDelete.mockResolvedValue(undefined);

      await controller.remove(id, actorId);

      expect(service.softDelete).toHaveBeenCalledWith(id, actorId);
    });
  });

  describe('getSubcategories', () => {
    it('should return subcategories for a problem category', async () => {
      const id = 'cat-uuid';
      const result = [
        { id: 'sub-1', categoryId: id, code: 'ANXIETY', name: 'Anxiety' },
        { id: 'sub-2', categoryId: id, code: 'DEPRESSION', name: 'Depression' },
      ];
      service.getSubcategories.mockResolvedValue(result as any);

      expect(await controller.getSubcategories(id)).toEqual(result);
      expect(service.getSubcategories).toHaveBeenCalledWith(id);
    });
  });

  describe('createSubcategory', () => {
    it('should create a subcategory for a problem category', async () => {
      const id = 'cat-uuid';
      const dto = { name: 'Anxiety', code: 'ANXIETY', isActive: true };
      const actorId = 'actor-uuid';
      const result = { id: 'sub-uuid', categoryId: id, ...dto };
      service.createSubcategory.mockResolvedValue(result as any);

      expect(await controller.createSubcategory(id, dto, actorId)).toEqual(result);
      expect(service.createSubcategory).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('updateSubcategory', () => {
    it('should update a subcategory', async () => {
      const subId = 'sub-uuid';
      const dto = { name: 'Severe Anxiety' };
      const actorId = 'actor-uuid';
      const result = { id: subId, code: 'ANXIETY', ...dto };
      service.updateSubcategory.mockResolvedValue(result as any);

      expect(await controller.updateSubcategory(subId, dto, actorId)).toEqual(result);
      expect(service.updateSubcategory).toHaveBeenCalledWith(subId, dto, actorId);
    });
  });

  describe('deleteSubcategory', () => {
    it('should soft delete a subcategory', async () => {
      const subId = 'sub-uuid';
      const actorId = 'actor-uuid';
      service.deleteSubcategory.mockResolvedValue(undefined);

      await controller.deleteSubcategory(subId, actorId);

      expect(service.deleteSubcategory).toHaveBeenCalledWith(subId, actorId);
    });
  });
});
