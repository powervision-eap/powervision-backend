import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import { ReferenceDataController } from './reference-data.controller';
import { ReferenceDataService } from './reference-data.service';
import { CreateReferenceItemDto, UpdateReferenceItemDto, ReorderReferenceItemsDto } from './dto';
import { PermissionGuard } from '@/common/guards';
import { PaginatedResponseDto } from '@/common/dto';

describe('ReferenceDataController', () => {
  let controller: ReferenceDataController;
  let service: jest.Mocked<ReferenceDataService>;

  const mockItem = {
    id: 'ri-uuid',
    category: 'license_type',
    value: 'lpc',
    label: 'Licensed Professional Counselor',
    description: null,
    sortOrder: 0,
    isActive: true,
    isSystem: false,
    metadata: null,
    createdBy: 'actor-uuid',
    updatedBy: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };

  beforeEach(async () => {
    const mockService = {
      findByCategory: jest.fn(),
      findAll: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
      reorder: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReferenceDataController],
      providers: [{ provide: ReferenceDataService, useValue: mockService }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ReferenceDataController>(ReferenceDataController);
    service = module.get(ReferenceDataService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findByCategory', () => {
    it('should return active items for the given category', async () => {
      const items = [mockItem] as any;
      service.findByCategory.mockResolvedValue(items);

      const result = await controller.findByCategory('license_type');

      expect(result).toEqual(items);
      expect(service.findByCategory).toHaveBeenCalledWith('license_type', undefined, false);
    });

    it('should return empty array when no items exist', async () => {
      service.findByCategory.mockResolvedValue([]);

      const result = await controller.findByCategory('nonexistent');

      expect(result).toEqual([]);
      expect(service.findByCategory).toHaveBeenCalledWith('nonexistent', undefined, false);
    });

    it('should pass accountId to the service when provided', async () => {
      const items = [mockItem] as any;
      service.findByCategory.mockResolvedValue(items);

      const result = await controller.findByCategory('employee_department', 'acc-uuid');

      expect(result).toEqual(items);
      expect(service.findByCategory).toHaveBeenCalledWith('employee_department', 'acc-uuid', false);
    });

    it('should pass includeInactive=true when query param is "true"', async () => {
      service.findByCategory.mockResolvedValue([mockItem] as any);

      await controller.findByCategory('employee_department', 'acc-uuid', 'true');

      expect(service.findByCategory).toHaveBeenCalledWith('employee_department', 'acc-uuid', true);
    });

    it('should default includeInactive to false when param is undefined', async () => {
      service.findByCategory.mockResolvedValue([]);

      await controller.findByCategory('license_type', undefined, undefined);

      expect(service.findByCategory).toHaveBeenCalledWith('license_type', undefined, false);
    });

    it('should treat non-"true" includeInactive as false', async () => {
      service.findByCategory.mockResolvedValue([]);

      await controller.findByCategory('license_type', undefined, 'false');

      expect(service.findByCategory).toHaveBeenCalledWith('license_type', undefined, false);
    });
  });

  describe('findAll', () => {
    it('should return paginated reference items', async () => {
      const paginated = new PaginatedResponseDto([mockItem] as any, 1, 1, 20) as any;
      service.findAll.mockResolvedValue(paginated);

      const result = await controller.findAll({ page: 1, limit: 20 } as any);

      expect(result).toEqual(paginated);
      expect(service.findAll).toHaveBeenCalledWith(1, 20);
    });
  });

  describe('create', () => {
    it('should create a reference item', async () => {
      const dto: CreateReferenceItemDto = {
        category: 'license_type',
        value: 'lpc',
        label: 'Licensed Professional Counselor',
      };
      service.create.mockResolvedValue(mockItem as any);

      const result = await controller.create(dto, 'actor-uuid');

      expect(result).toEqual(mockItem);
      expect(service.create).toHaveBeenCalledWith(dto, 'actor-uuid');
    });
  });

  describe('reorder', () => {
    it('should bulk update sort order', async () => {
      const dto: ReorderReferenceItemsDto = {
        items: [
          { id: 'ri-1', sortOrder: 0 },
          { id: 'ri-2', sortOrder: 1 },
        ],
      };
      service.reorder.mockResolvedValue(undefined);

      await controller.reorder(dto, 'actor-uuid');

      expect(service.reorder).toHaveBeenCalledWith(dto.items, 'actor-uuid');
    });
  });

  describe('update', () => {
    it('should update a reference item', async () => {
      const dto: UpdateReferenceItemDto = { label: 'Updated LPC' };
      const updated = { ...mockItem, label: 'Updated LPC' };
      service.update.mockResolvedValue(updated as any);

      const result = await controller.update('ri-uuid', dto, 'actor-uuid');

      expect(result).toEqual(updated);
      expect(service.update).toHaveBeenCalledWith('ri-uuid', dto, 'actor-uuid');
    });
  });

  describe('remove', () => {
    it('should soft-delete a reference item', async () => {
      service.softDelete.mockResolvedValue(undefined);

      await controller.remove('ri-uuid', 'actor-uuid');

      expect(service.softDelete).toHaveBeenCalledWith('ri-uuid', 'actor-uuid');
    });

    it('should propagate 409 ConflictException from service', async () => {
      service.softDelete.mockRejectedValue(
        new ConflictException('This item is in use and cannot be deleted'),
      );

      await expect(controller.remove('ri-uuid', 'actor-uuid')).rejects.toThrow(ConflictException);
      await expect(controller.remove('ri-uuid', 'actor-uuid')).rejects.toThrow(
        'This item is in use and cannot be deleted',
      );
    });
  });
});
