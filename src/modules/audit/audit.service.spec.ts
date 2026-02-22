import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ClsService } from 'nestjs-cls';
import { AuditService } from './audit.service';
import { AuditLog, User } from '@/database/entities';

describe('AuditService', () => {
  let service: AuditService;

  const mockAuditRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findAndCount: jest.fn(),
  };

  const mockUserRepository = {
    find: jest.fn().mockResolvedValue([]),
  };

  const mockClsService = { get: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditService,
        {
          provide: getRepositoryToken(AuditLog),
          useValue: mockAuditRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: ClsService,
          useValue: mockClsService,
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

      mockAuditRepository.create.mockReturnValue(auditLog);
      mockAuditRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockAuditRepository.create).toHaveBeenCalledWith({
        ...dto,
        ipAddress: undefined,
        userAgent: undefined,
        oldValue: null,
        newValue: null,
      });
      expect(mockAuditRepository.save).toHaveBeenCalledWith(auditLog);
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

      mockAuditRepository.create.mockReturnValue(auditLog);
      mockAuditRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockAuditRepository.create).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        ipAddress: undefined,
        userAgent: undefined,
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

      mockAuditRepository.create.mockReturnValue(auditLog);
      mockAuditRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockAuditRepository.create).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        ipAddress: undefined,
        userAgent: undefined,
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
      mockAuditRepository.create.mockReturnValue(auditLog);
      mockAuditRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      const createCall = mockAuditRepository.create.mock.calls[0][0];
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
      mockAuditRepository.create.mockReturnValue(auditLog);
      mockAuditRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      const createCall = mockAuditRepository.create.mock.calls[0][0];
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
      mockAuditRepository.create.mockReturnValue(auditLog);
      mockAuditRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockAuditRepository.create).toHaveBeenCalledWith(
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

      mockAuditRepository.create.mockReturnValue(auditLog);
      mockAuditRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockAuditRepository.create).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        ipAddress: undefined,
        userAgent: undefined,
        oldValue: JSON.stringify(oldValue),
        newValue: JSON.stringify(newValue),
      });
    });

    it('should use CLS ipAddress/userAgent as fallback when not in dto', async () => {
      mockClsService.get.mockImplementation((key: string) => {
        if (key === 'ipAddress') return '10.0.0.1';
        if (key === 'userAgent') return 'TestAgent/1.0';
        return undefined;
      });

      const dto = {
        action: 'CREATE' as const,
        entityType: 'user',
        entityId: '123',
        actorId: '456',
      };
      const auditLog = { ...dto, id: '789', createdAt: new Date() };
      mockAuditRepository.create.mockReturnValue(auditLog);
      mockAuditRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockAuditRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ipAddress: '10.0.0.1',
          userAgent: 'TestAgent/1.0',
        }),
      );
    });

    it('should prefer explicit dto ipAddress/userAgent values over CLS values', async () => {
      mockClsService.get.mockImplementation((key: string) => {
        if (key === 'ipAddress') return '10.0.0.1';
        if (key === 'userAgent') return 'ClsAgent/1.0';
        return undefined;
      });

      const dto = {
        action: 'UPDATE' as const,
        entityType: 'user',
        entityId: '123',
        actorId: '456',
        ipAddress: '1.2.3.4',
        userAgent: 'ExplicitAgent/2.0',
      };
      const auditLog = { ...dto, id: '789', createdAt: new Date() };
      mockAuditRepository.create.mockReturnValue(auditLog);
      mockAuditRepository.save.mockResolvedValue(auditLog);

      await service.log(dto);

      expect(mockAuditRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ipAddress: '1.2.3.4',
          userAgent: 'ExplicitAgent/2.0',
        }),
      );
    });

    it('should handle CLS returning undefined gracefully (no crash)', async () => {
      mockClsService.get.mockReturnValue(undefined);

      const dto = {
        action: 'DELETE' as const,
        entityType: 'user',
        entityId: '123',
        actorId: '456',
      };
      const auditLog = { ...dto, id: '789', createdAt: new Date() };
      mockAuditRepository.create.mockReturnValue(auditLog);
      mockAuditRepository.save.mockResolvedValue(auditLog);

      await expect(service.log(dto)).resolves.not.toThrow();

      expect(mockAuditRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ipAddress: undefined,
          userAgent: undefined,
        }),
      );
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
      const sort = { sortBy: 'createdAt', sortOrder: 'DESC' } as any;
      const mockData = [
        { id: '1', actorId: 'user-1', oldValue: null, newValue: null } as AuditLog,
        { id: '2', actorId: 'user-2', oldValue: null, newValue: null } as AuditLog,
      ];

      mockAuditRepository.findAndCount.mockResolvedValue([mockData, 2]);
      mockUserRepository.find.mockResolvedValue([
        { id: 'user-1', firstName: 'John', lastName: 'Doe' },
        { id: 'user-2', firstName: 'Jane', lastName: 'Smith' },
      ]);

      const result = await service.findAll(query, sort);

      expect(result.data).toHaveLength(2);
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

      mockAuditRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockAuditRepository.findAndCount).toHaveBeenCalledWith({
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

      mockAuditRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockAuditRepository.findAndCount).toHaveBeenCalledWith({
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

      mockAuditRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockAuditRepository.findAndCount).toHaveBeenCalledWith({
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

      mockAuditRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockAuditRepository.findAndCount).toHaveBeenCalledWith({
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

      mockAuditRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockAuditRepository.findAndCount).toHaveBeenCalledWith({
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

      mockAuditRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockAuditRepository.findAndCount).toHaveBeenCalledWith({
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

      mockAuditRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockAuditRepository.findAndCount).toHaveBeenCalledWith({
        where: {},
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
    });

    it('should use default page and limit when not in query', async () => {
      const query = {} as any;
      const sort = {} as any;

      mockAuditRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(query, sort);

      expect(mockAuditRepository.findAndCount).toHaveBeenCalledWith({
        where: {},
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
    });
  });
});
