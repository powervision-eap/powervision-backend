import { Test, TestingModule } from '@nestjs/testing';
import { ServiceCodesController } from './service-codes.controller';
import { ServiceCodesService } from './service-codes.service';
import { PermissionGuard } from '@/common/guards';
import { AdminPaginationDto } from '@/common/dto';

class ServiceCodesQueryDtoStub extends AdminPaginationDto {
  search?: string;
  categories?: string;
}

describe('ServiceCodesController', () => {
  let controller: ServiceCodesController;
  let service: {
    findAll: jest.Mock;
    findById: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    softDelete: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      findAll: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ServiceCodesController],
      providers: [{ provide: ServiceCodesService, useValue: service }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ServiceCodesController>(ServiceCodesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should return paginated service codes without filters', async () => {
      const query = new ServiceCodesQueryDtoStub();
      query.page = 1;
      query.limit = 20;

      const result = {
        data: [
          { id: 'sc-1', code: 'EAP001', name: 'Counseling' },
          { id: 'sc-2', code: 'EAP002', name: 'Consultation' },
        ],
        meta: { total: 2, page: 1, limit: 20, totalPages: 1, hasNext: false, hasPrev: false },
      };
      service.findAll.mockResolvedValue(result as any);

      expect(await controller.findAll(query as any)).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(1, 20, undefined, undefined);
    });

    it('should pass search and parsed categories to the service', async () => {
      const query = new ServiceCodesQueryDtoStub();
      query.page = 1;
      query.limit = 20;
      query.search = 'counsel';
      query.categories = 'individual,organizational';

      service.findAll.mockResolvedValue({ data: [], meta: {} } as any);

      await controller.findAll(query as any);

      expect(service.findAll).toHaveBeenCalledWith(1, 20, 'counsel', [
        'individual',
        'organizational',
      ]);
    });
  });

  describe('findOne', () => {
    it('should return service code by ID', async () => {
      const id = 'sc-uuid';
      const result = { id, code: 'EAP001', name: 'Counseling', category: 'Mental Health' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findOne(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('create', () => {
    it('should create a service code', async () => {
      const dto = {
        code: 'EAP001',
        name: 'Counseling',
        category: 'Mental Health',
        isBillable: true,
        isActive: true,
      };
      const actorId = 'actor-uuid';
      const result = { id: 'sc-uuid', ...dto };
      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actorId)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('update', () => {
    it('should update a service code', async () => {
      const id = 'sc-uuid';
      const dto = { name: 'Updated Counseling', category: 'Mental Health Updated' };
      const actorId = 'actor-uuid';
      const result = { id, code: 'EAP001', ...dto };
      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('remove', () => {
    it('should soft delete a service code', async () => {
      const id = 'sc-uuid';
      const actorId = 'actor-uuid';
      service.softDelete.mockResolvedValue(undefined);

      await controller.remove(id, actorId);

      expect(service.softDelete).toHaveBeenCalledWith(id, actorId);
    });
  });
});
