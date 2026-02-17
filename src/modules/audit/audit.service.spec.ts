import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuditService } from './audit.service';
import { AuditLog } from '@/database/entities';

describe('AuditService', () => {
  let service: AuditService;

  const mockRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findAndCount: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditService,
        {
          provide: getRepositoryToken(AuditLog),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<AuditService>(AuditService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('log', () => {
    it('should create and save an audit log', async () => {
      const dto = {
        action: 'CREATE' as const,
        entityType: 'user',
        entityId: '123',
        actorId: '456',
      };

      const auditLog = { ...dto, id: '789', createdAt: new Date() };

      mockRepository.create.mockReturnValue(auditLog);
      mockRepository.save.mockResolvedValue(auditLog);

      const result = await service.log(dto);

      expect(mockRepository.create).toHaveBeenCalledWith({
        ...dto,
        oldValue: null,
        newValue: null,
      });
      expect(mockRepository.save).toHaveBeenCalledWith(auditLog);
      expect(result).toEqual(auditLog);
    });

    it('should stringify oldValue when provided', async () => {
      const oldValue = { id: '123', name: 'Old Name' };
      const dto = {
        action: 'UPDATE' as const,
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        oldValue,
      };

      const auditLog = { ...dto, id: '789', createdAt: new Date() };

      mockRepository.create.mockReturnValue(auditLog);
      mockRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockRepository.create).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        oldValue: JSON.stringify(oldValue),
        newValue: null,
      });
    });

    it('should stringify newValue when provided', async () => {
      const newValue = { id: '123', name: 'New Name' };
      const dto = {
        action: 'UPDATE' as const,
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        newValue,
      };

      const auditLog = { ...dto, id: '789', createdAt: new Date() };

      mockRepository.create.mockReturnValue(auditLog);
      mockRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockRepository.create).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        oldValue: null,
        newValue: JSON.stringify(newValue),
      });
    });

    it('should strip sensitive fields from oldValue and newValue', async () => {
      const oldValue = { id: '123', passwordHash: 'hashed', refreshToken: 'token123' };
      const newValue = { id: '123', password: 'plain', otpSecret: 'secret', resetToken: 'reset' };
      const dto = {
        action: 'UPDATE' as const,
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        oldValue,
        newValue,
      };

      const auditLog = { ...dto, id: '789', createdAt: new Date() };
      mockRepository.create.mockReturnValue(auditLog);
      mockRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      const createCall = mockRepository.create.mock.calls[0][0];
      // oldValue and newValue are JSON strings after stripSensitive + JSON.stringify
      expect(createCall.oldValue).toContain('[REDACTED]');
      expect(createCall.oldValue).toContain('"id":"123"');
      expect(createCall.oldValue).not.toContain('hashed');
      expect(createCall.oldValue).not.toContain('token123');
      expect(createCall.newValue).toContain('[REDACTED]');
      expect(createCall.newValue).toContain('"id":"123"');
      expect(createCall.newValue).not.toContain('plain');
      expect(createCall.newValue).not.toContain('secret');
    });

    it('should handle non-object values in stripSensitive gracefully', async () => {
      // Pass a string as oldValue — triggers stripSensitive with non-object
      const dto = {
        action: 'UPDATE' as const,
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        oldValue: 'plain-string' as any,
      };

      const auditLog = { ...dto, id: '789', createdAt: new Date() };
      mockRepository.create.mockReturnValue(auditLog);
      mockRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      const createCall = mockRepository.create.mock.calls[0][0];
      // stripSensitive returns the string as-is, then JSON.stringify wraps it
      expect(createCall.oldValue).toBe('"plain-string"');
    });

    it('should handle null/undefined values without stripping', async () => {
      const dto = {
        action: 'DELETE' as const,
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        oldValue: null as any,
        newValue: undefined as any,
      };

      const auditLog = { ...dto, id: '789', createdAt: new Date() };
      mockRepository.create.mockReturnValue(auditLog);
      mockRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          oldValue: null,
          newValue: null,
        }),
      );
    });

    it('should stringify both oldValue and newValue when provided', async () => {
      const oldValue = { id: '123', name: 'Old Name' };
      const newValue = { id: '123', name: 'New Name' };
      const dto = {
        action: 'UPDATE' as const,
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        oldValue,
        newValue,
      };

      const auditLog = { ...dto, id: '789', createdAt: new Date() };

      mockRepository.create.mockReturnValue(auditLog);
      mockRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockRepository.create).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        oldValue: JSON.stringify(oldValue),
        newValue: JSON.stringify(newValue),
      });
    });
  });

  describe('findAll', () => {
    it('should return paginated audit logs', async () => {
      const query = {
        page: 1,
        limit: 20,
        get skip() {
          return 0;
        },
      } as any;
      const sort = { sortBy: 'createdAt', sortOrder: 'desc' } as any;
      const mockData = [{ id: '1' }, { id: '2' }] as AuditLog[];

      mockRepository.findAndCount.mockResolvedValue([mockData, 2]);

      const result = await service.findAll(query, sort);

      expect(result.data).toEqual(mockData);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
    });

    it('should filter by action when provided', async () => {
      const query = {
        page: 1,
        limit: 20,
        action: 'CREATE' as const,
        get skip() {
          return 0;
        },
      } as any;
      const sort = { sortBy: 'createdAt', sortOrder: 'DESC' } as any;

      mockRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        where: { action: 'CREATE' },
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
    });

    it('should filter by entityType when provided', async () => {
      const query = {
        page: 1,
        limit: 20,
        entityType: 'user',
        get skip() {
          return 0;
        },
      } as any;
      const sort = { sortBy: 'createdAt', sortOrder: 'DESC' } as any;

      mockRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        where: { entityType: 'user' },
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
    });

    it('should filter by entityId when provided', async () => {
      const query = {
        page: 1,
        limit: 20,
        entityId: 'entity-123',
        get skip() {
          return 0;
        },
      } as any;
      const sort = { sortBy: 'createdAt', sortOrder: 'DESC' } as any;

      mockRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        where: { entityId: 'entity-123' },
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
    });

    it('should filter by actorId when provided', async () => {
      const query = {
        page: 1,
        limit: 20,
        actorId: 'actor-123',
        get skip() {
          return 0;
        },
      } as any;
      const sort = { sortBy: 'createdAt', sortOrder: 'DESC' } as any;

      mockRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        where: { actorId: 'actor-123' },
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
    });

    it('should filter by multiple criteria when provided', async () => {
      const query = {
        page: 2,
        limit: 10,
        action: 'UPDATE' as const,
        entityType: 'case',
        entityId: 'case-456',
        actorId: 'user-789',
        get skip() {
          return 10;
        },
      } as any;
      const sort = { sortBy: 'createdAt', sortOrder: 'DESC' } as any;

      mockRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        where: {
          action: 'UPDATE',
          entityType: 'case',
          entityId: 'case-456',
          actorId: 'user-789',
        },
        order: { createdAt: 'DESC' },
        skip: 10,
        take: 10,
      });
    });

    it('should use custom sort field and order', async () => {
      const query = {
        page: 1,
        limit: 20,
        get skip() {
          return 0;
        },
      } as any;
      const sort = { sortBy: 'action', sortOrder: 'ASC' } as any;

      mockRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        where: {},
        order: { action: 'ASC' },
        skip: 0,
        take: 20,
      });
    });

    it('should handle empty where clause when no filters provided', async () => {
      const query = {
        page: 1,
        limit: 20,
        get skip() {
          return 0;
        },
      } as any;
      const sort = { sortBy: 'createdAt', sortOrder: 'DESC' } as any;

      mockRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        where: {},
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
    });

    it('should use default page and limit when not in query', async () => {
      const query = {} as any;
      const sort = {} as any;

      mockRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockRepository.findAndCount).toHaveBeenCalledWith({
        where: {},
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
    });
  });
});
