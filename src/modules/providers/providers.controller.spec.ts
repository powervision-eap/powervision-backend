import { Test, TestingModule } from '@nestjs/testing';
import { ProvidersController } from './providers.controller';
import { ProvidersService } from './providers.service';
import { OutlookService } from '@/integrations/outlook/outlook.service';
import { CreateProviderDto, UpdateProviderDto } from './dto';
import { PermissionGuard } from '@/common/guards';

describe('ProvidersController', () => {
  let controller: ProvidersController;
  let service: jest.Mocked<ProvidersService>;

  const mockProvider = {
    id: 'provider-uuid',
    userId: 'user-uuid',
    user: null,
    firstName: 'John',
    lastName: 'Doe',
    email: 'john.doe@example.com',
    phone: '555-0100',
    licenseNumber: 'PSY123456',
    specializations: ['Clinical Psychology'],
    credentials: 'PhD, Licensed Psychologist',
    photoUrl: null,
    bio: 'Experienced clinical psychologist',
    maxCaseload: 20,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: null,
    updatedBy: null,
    deletedAt: null,
  } as any;

  const mockPaginatedResponse = {
    data: [mockProvider],
    meta: {
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    },
  } as any;

  beforeEach(async () => {
    const mockService = {
      create: jest.fn(),
      findAll: jest.fn(),
      suggest: jest.fn(),
      findActive: jest.fn(),
      findByUserId: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
    };

    const mockOutlookService = {
      getProviderCalendar: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProvidersController],
      providers: [
        { provide: ProvidersService, useValue: mockService },
        { provide: OutlookService, useValue: mockOutlookService },
      ],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ProvidersController>(ProvidersController);
    service = module.get(ProvidersService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should create a provider', async () => {
      const dto: CreateProviderDto = {
        userId: 'user-uuid',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        phone: '555-0100',
        licenseNumber: 'PSY123456',
        specializations: ['Clinical Psychology'],
        isActive: true,
      };

      service.create.mockResolvedValue(mockProvider);

      const result = await controller.create(dto, 'actor-uuid');

      expect(result).toEqual(mockProvider);
      expect(service.create).toHaveBeenCalledWith(dto, 'actor-uuid');
    });
  });

  describe('findAll', () => {
    // findAll now takes actorId as the first param (provider-scoped ownership check)
    const actorId = 'actor-uuid';

    it('should use default page and limit when not provided', async () => {
      service.findAll.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findAll(actorId);

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findAll).toHaveBeenCalledWith(1, 20, undefined, undefined, undefined);
    });

    it('should return paginated providers with custom page and limit', async () => {
      service.findAll.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findAll(actorId, 2, 10);

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findAll).toHaveBeenCalledWith(2, 10, undefined, undefined, undefined);
    });

    it('should forward specialization and language filters to the service', async () => {
      service.findAll.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findAll(actorId, 1, 20, 'anxiety', undefined, 'fil');

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findAll).toHaveBeenCalledWith(1, 20, 'anxiety', undefined, 'fil');
    });
  });

  describe('suggest', () => {
    it('should return provider suggestions with default limit', async () => {
      const suggestions = [
        {
          id: 'p1',
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@example.com',
          licenseNumber: 'PSY123456',
          specializations: [],
        },
      ];
      service.suggest.mockResolvedValue(suggestions);

      const result = await controller.suggest('jo');

      expect(result).toEqual(suggestions);
      // default limit is 8; Math.min(8, 20) === 8
      expect(service.suggest).toHaveBeenCalledWith('jo', 8);
    });

    it('should cap limit at 20', async () => {
      service.suggest.mockResolvedValue([]);

      await controller.suggest('jo', 50);

      expect(service.suggest).toHaveBeenCalledWith('jo', 20);
    });

    it('should pass a custom limit within bounds unchanged', async () => {
      service.suggest.mockResolvedValue([]);

      await controller.suggest('jo', 5);

      expect(service.suggest).toHaveBeenCalledWith('jo', 5);
    });

    it('should delegate an empty q to the service (service returns [])', async () => {
      service.suggest.mockResolvedValue([]);

      const result = await controller.suggest('', 8);

      expect(result).toEqual([]);
      expect(service.suggest).toHaveBeenCalledWith('', 8);
    });
  });

  describe('findActive', () => {
    it('should return paginated active providers', async () => {
      service.findActive.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findActive(1, 20);

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findActive).toHaveBeenCalledWith(1, 20);
    });

    it('should return active providers with custom page and limit', async () => {
      service.findActive.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findActive(3, 15);

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findActive).toHaveBeenCalledWith(3, 15);
    });

    it('should use default values when no params provided', async () => {
      service.findActive.mockResolvedValue(mockPaginatedResponse);

      const result = await controller.findActive();

      expect(result).toEqual(mockPaginatedResponse);
      expect(service.findActive).toHaveBeenCalledWith(1, 20);
    });
  });

  describe('findByUser', () => {
    it('should return provider by user ID', async () => {
      service.findByUserId.mockResolvedValue(mockProvider);

      const result = await controller.findByUser('user-uuid');

      expect(result).toEqual(mockProvider);
      expect(service.findByUserId).toHaveBeenCalledWith('user-uuid');
    });
  });

  describe('findById', () => {
    it('should return provider by ID', async () => {
      service.findById.mockResolvedValue(mockProvider);

      // findById requires actorId to check provider ownership scope
      const result = await controller.findById('provider-uuid', 'actor-uuid');

      expect(result).toEqual(mockProvider);
      expect(service.findById).toHaveBeenCalledWith('provider-uuid');
    });
  });

  describe('update', () => {
    it('should update a provider', async () => {
      const dto: UpdateProviderDto = {
        specializations: ['Clinical Psychology', 'Family Therapy'],
      };

      const updatedProvider = { ...mockProvider, ...dto };
      service.update.mockResolvedValue(updatedProvider);

      const result = await controller.update('provider-uuid', dto, 'actor-uuid');

      expect(result).toEqual(updatedProvider);
      expect(service.update).toHaveBeenCalledWith('provider-uuid', dto, 'actor-uuid');
    });
  });

  describe('remove', () => {
    it('should soft delete a provider', async () => {
      service.softDelete.mockResolvedValue(undefined);

      const result = await controller.remove('provider-uuid', 'actor-uuid');

      expect(result).toEqual({ message: 'Provider deleted successfully' });
      expect(service.softDelete).toHaveBeenCalledWith('provider-uuid', 'actor-uuid');
    });
  });
});
