import { Test, TestingModule } from '@nestjs/testing';
import { CustomFieldsController } from './custom-fields.controller';
import { CustomFieldsService } from './custom-fields.service';
import { PermissionGuard } from '@/common/guards';

describe('CustomFieldsController', () => {
  let controller: CustomFieldsController;
  let service: jest.Mocked<CustomFieldsService>;

  const mockField = {
    id: 'cf-uuid',
    accountId: 'acc-uuid',
    formTarget: 'employee',
    fieldKey: 'department',
    label: 'Department',
    fieldType: 'select' as const,
    isActive: true,
    isSystem: true,
    sortOrder: 0,
    mappedColumn: 'department',
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    createdBy: null,
    updatedBy: null,
    account: null,
  };

  beforeEach(async () => {
    const mockService = {
      findByAccountAndTarget: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
      getUsageCounts: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [CustomFieldsController],
      providers: [{ provide: CustomFieldsService, useValue: mockService }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<CustomFieldsController>(CustomFieldsController);
    service = module.get(CustomFieldsService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  // --------------------------------------------------------------------------
  // findByAccount
  // --------------------------------------------------------------------------

  describe('findByAccount', () => {
    it('should return field definitions for an account', async () => {
      service.findByAccountAndTarget.mockResolvedValue([mockField] as any);

      const result = await controller.findByAccount('acc-uuid');

      expect(result).toEqual([mockField]);
      expect(service.findByAccountAndTarget).toHaveBeenCalledWith('acc-uuid', 'employee', false);
    });

    it('should pass formTarget param when provided', async () => {
      service.findByAccountAndTarget.mockResolvedValue([]);

      await controller.findByAccount('acc-uuid', 'provider');

      expect(service.findByAccountAndTarget).toHaveBeenCalledWith('acc-uuid', 'provider', false);
    });

    it('should pass includeInactive=true when query param is "true"', async () => {
      service.findByAccountAndTarget.mockResolvedValue([mockField] as any);

      await controller.findByAccount('acc-uuid', 'employee', 'true');

      expect(service.findByAccountAndTarget).toHaveBeenCalledWith('acc-uuid', 'employee', true);
    });

    it('should default includeInactive to false', async () => {
      service.findByAccountAndTarget.mockResolvedValue([]);

      await controller.findByAccount('acc-uuid', 'employee', undefined);

      expect(service.findByAccountAndTarget).toHaveBeenCalledWith('acc-uuid', 'employee', false);
    });

    it('should return empty array when no definitions exist', async () => {
      service.findByAccountAndTarget.mockResolvedValue([]);

      const result = await controller.findByAccount('acc-uuid');

      expect(result).toEqual([]);
    });
  });

  // --------------------------------------------------------------------------
  // create
  // --------------------------------------------------------------------------

  describe('create', () => {
    it('should create a text field', async () => {
      const dto = {
        accountId: 'acc-uuid',
        formTarget: 'employee',
        label: 'Cost Center',
        fieldType: 'text' as const,
      };
      const created = { ...mockField, ...dto, fieldKey: 'cost_center', isSystem: false };
      service.create.mockResolvedValue(created as any);

      const result = await controller.create(dto, 'actor-uuid');

      expect(result).toEqual(created);
      expect(service.create).toHaveBeenCalledWith(dto, 'actor-uuid');
    });

    it('should create a select field', async () => {
      const dto = {
        accountId: 'acc-uuid',
        formTarget: 'employee',
        label: 'Team',
        fieldType: 'select' as const,
      };
      service.create.mockResolvedValue({ ...mockField, ...dto } as any);

      await controller.create(dto, 'actor-uuid');

      expect(service.create).toHaveBeenCalledWith(dto, 'actor-uuid');
    });
  });

  // --------------------------------------------------------------------------
  // update
  // --------------------------------------------------------------------------

  describe('update', () => {
    it('should update label', async () => {
      const dto = { label: 'Updated Department' };
      const updated = { ...mockField, label: 'Updated Department' };
      service.update.mockResolvedValue(updated as any);

      const result = await controller.update('cf-uuid', dto, 'actor-uuid');

      expect(result).toEqual(updated);
      expect(service.update).toHaveBeenCalledWith('cf-uuid', dto, 'actor-uuid');
    });

    it('should update fieldType', async () => {
      const dto = { fieldType: 'text' as const };
      const updated = { ...mockField, fieldType: 'text' };
      service.update.mockResolvedValue(updated as any);

      const result = await controller.update('cf-uuid', dto, 'actor-uuid');

      expect(result.fieldType).toBe('text');
      expect(service.update).toHaveBeenCalledWith('cf-uuid', dto, 'actor-uuid');
    });

    it('should update isActive', async () => {
      const dto = { isActive: false };
      const updated = { ...mockField, isActive: false };
      service.update.mockResolvedValue(updated as any);

      const result = await controller.update('cf-uuid', dto, 'actor-uuid');

      expect(result.isActive).toBe(false);
    });

    it('should update multiple fields at once', async () => {
      const dto = { label: 'Renamed', fieldType: 'text' as const, isActive: false };
      const updated = { ...mockField, ...dto };
      service.update.mockResolvedValue(updated as any);

      const result = await controller.update('cf-uuid', dto, 'actor-uuid');

      expect(result.label).toBe('Renamed');
      expect(result.fieldType).toBe('text');
      expect(result.isActive).toBe(false);
    });
  });

  // --------------------------------------------------------------------------
  // remove
  // --------------------------------------------------------------------------

  // --------------------------------------------------------------------------
  // getUsage
  // --------------------------------------------------------------------------

  describe('getUsage', () => {
    it('should return usage counts for an account', async () => {
      const counts = {
        fields: { department: 5, division: 0 },
        options: { 'employee_department::hr': 3, 'employee_department::eng': 2 },
      };
      service.getUsageCounts.mockResolvedValue(counts);

      const result = await controller.getUsage('acc-uuid');

      expect(result).toEqual(counts);
      expect(service.getUsageCounts).toHaveBeenCalledWith('acc-uuid', 'employee');
    });

    it('should pass formTarget when provided', async () => {
      service.getUsageCounts.mockResolvedValue({ fields: {}, options: {} });

      await controller.getUsage('acc-uuid', 'provider');

      expect(service.getUsageCounts).toHaveBeenCalledWith('acc-uuid', 'provider');
    });

    it('should return empty counts when nothing is used', async () => {
      service.getUsageCounts.mockResolvedValue({ fields: {}, options: {} });

      const result = await controller.getUsage('acc-uuid');

      expect(result.fields).toEqual({});
      expect(result.options).toEqual({});
    });
  });

  // --------------------------------------------------------------------------
  // remove
  // --------------------------------------------------------------------------

  describe('remove', () => {
    it('should soft-delete a field definition', async () => {
      service.softDelete.mockResolvedValue(undefined);

      await controller.remove('cf-uuid', 'actor-uuid');

      expect(service.softDelete).toHaveBeenCalledWith('cf-uuid', 'actor-uuid');
    });
  });
});
