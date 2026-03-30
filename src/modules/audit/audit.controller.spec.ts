import { Test, TestingModule } from '@nestjs/testing';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto';
import { SortOrder } from '@/common/dto';
import { PermissionGuard } from '@/common/guards';

describe('AuditController', () => {
  let controller: AuditController;
  let service: {
    findAll: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      findAll: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuditController],
      providers: [{ provide: AuditService, useValue: service }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<AuditController>(AuditController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should call service.findAll passing the same query object for both params', async () => {
      const query = new AuditQueryDto();
      query.page = 1;
      query.limit = 20;
      query.action = 'CREATE';
      query.entityType = 'user';
      query.sortBy = 'createdAt';
      query.sortOrder = SortOrder.DESC;

      const result = {
        data: [{ id: 'audit-uuid', action: 'CREATE' }],
        total: 1,
        page: 1,
        limit: 20,
      };

      service.findAll.mockResolvedValue(result as any);

      // Controller now uses a single @Query() binding and passes query as both args
      expect(await controller.findAll(query)).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(query, query);
    });

    it('should work with minimal params (page + limit only)', async () => {
      const query = new AuditQueryDto();
      query.page = 1;
      query.limit = 20;

      const result = { data: [], total: 0, page: 1, limit: 20 };

      service.findAll.mockResolvedValue(result as any);

      expect(await controller.findAll(query)).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(query, query);
    });

    it('should propagate service rejection', async () => {
      const query = new AuditQueryDto();
      service.findAll.mockRejectedValue(new Error('DB error'));

      await expect(controller.findAll(query)).rejects.toThrow('DB error');
    });
  });
});
