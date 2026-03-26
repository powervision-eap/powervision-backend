import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { DataSource, IsNull, Repository } from 'typeorm';
import { ReferenceDataService } from './reference-data.service';
import { ReferenceItem } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { PaginatedResponseDto } from '@/common/dto';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';

describe('ReferenceDataService', () => {
  let service: ReferenceDataService;
  let repository: jest.Mocked<Repository<ReferenceItem>>;
  let auditService: jest.Mocked<Partial<AuditService>>;
  let dataSource: { transaction: jest.Mock; query: jest.Mock };

  const mockTransactionManager = { update: jest.fn() };

  beforeEach(async () => {
    const mockRepository = createMockRepository();
    const mockAudit = createMockAuditService();
    mockTransactionManager.update.mockReset();
    mockTransactionManager.update.mockResolvedValue({ affected: 1 });

    dataSource = {
      transaction: jest.fn((cb: (manager: typeof mockTransactionManager) => Promise<void>) =>
        cb(mockTransactionManager),
      ),
      // Default: item is NOT in use — overridden per test when usage is needed
      query: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReferenceDataService,
        { provide: getRepositoryToken(ReferenceItem), useValue: mockRepository },
        { provide: AuditService, useValue: mockAudit },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();

    service = module.get<ReferenceDataService>(ReferenceDataService);
    repository = module.get(getRepositoryToken(ReferenceItem));
    auditService = module.get(AuditService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // --------------------------------------------------------------------------
  // findByCategory
  // --------------------------------------------------------------------------

  describe('findByCategory', () => {
    it('should return items from DB and cache them', async () => {
      const items = [
        { id: 'ri-1', category: 'license_type', value: 'lpc', label: 'LPC' },
        { id: 'ri-2', category: 'license_type', value: 'lcsw', label: 'LCSW' },
      ];
      repository.find.mockResolvedValue(items as any);

      const result = await service.findByCategory('license_type');

      expect(result).toEqual(items);
      expect(repository.find).toHaveBeenCalledTimes(1);
      expect(repository.find).toHaveBeenCalledWith({
        where: { category: 'license_type', isActive: true, deletedAt: IsNull() },
        order: { sortOrder: 'ASC', label: 'ASC' },
      });
    });

    it('should return cached items on second call', async () => {
      const items = [{ id: 'ri-1', category: 'license_type', value: 'lpc', label: 'LPC' }];
      repository.find.mockResolvedValue(items as any);

      await service.findByCategory('license_type');
      const cachedResult = await service.findByCategory('license_type');

      // DB should only be hit once despite two invocations
      expect(repository.find).toHaveBeenCalledTimes(1);
      expect(cachedResult).toEqual(items);
    });

    it('should query with correct filters and sort', async () => {
      repository.find.mockResolvedValue([]);

      await service.findByCategory('specialization');

      expect(repository.find).toHaveBeenCalledWith({
        where: { category: 'specialization', isActive: true, deletedAt: IsNull() },
        order: { sortOrder: 'ASC', label: 'ASC' },
      });
    });

    it('should use QueryBuilder with OR predicate when accountId is provided', async () => {
      const globalItem = {
        id: 'ri-global',
        category: 'employee_department',
        value: 'engineering',
        label: 'Engineering',
        accountId: null,
      };
      const accountItem = {
        id: 'ri-scoped',
        category: 'employee_department',
        value: 'it_ops',
        label: 'IT Ops',
        accountId: 'acc-uuid',
      };

      // Mock createQueryBuilder to return a controllable qb instance
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([globalItem, accountItem]),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      const result = await service.findByCategory('employee_department', 'acc-uuid');

      expect(result).toEqual([globalItem, accountItem]);
      expect(qb.where).toHaveBeenCalledWith('ri.category = :category', {
        category: 'employee_department',
      });
      expect(qb.andWhere).toHaveBeenCalledWith(
        '(ri.accountId = :accountId OR ri.accountId IS NULL)',
        { accountId: 'acc-uuid' },
      );
      // repository.find should NOT be called — QueryBuilder path is used
      expect(repository.find).not.toHaveBeenCalled();
    });

    it('should cache account-scoped results under composite key and not pollute global cache', async () => {
      const globalItems = [
        {
          id: 'ri-1',
          category: 'employee_department',
          value: 'eng',
          label: 'Eng',
          accountId: null,
        },
      ];
      const scopedItems = [
        ...globalItems,
        {
          id: 'ri-2',
          category: 'employee_department',
          value: 'custom',
          label: 'Custom',
          accountId: 'acc-uuid',
        },
      ];

      // No-accountId call uses repository.find
      repository.find.mockResolvedValue(globalItems as any);
      await service.findByCategory('employee_department');
      expect(repository.find).toHaveBeenCalledTimes(1);

      // Account-scoped call uses QueryBuilder — return same instance so service gets it
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(scopedItems as any),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      const scoped = await service.findByCategory('employee_department', 'acc-uuid');
      expect(scoped).toEqual(scopedItems);

      // Second account-scoped call should hit cache — getMany NOT called again
      qb.getMany.mockResolvedValue([]);
      const cached = await service.findByCategory('employee_department', 'acc-uuid');
      expect(cached).toEqual(scopedItems);
    });

    it('should return empty array when no account-scoped or global items exist', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      const result = await service.findByCategory('employee_department', 'acc-uuid');

      expect(result).toEqual([]);
    });

    it('should include inactive items when includeInactive=true (no accountId)', async () => {
      const items = [
        { id: 'ri-1', category: 'license_type', value: 'lpc', label: 'LPC', isActive: true },
        { id: 'ri-2', category: 'license_type', value: 'old', label: 'Old', isActive: false },
      ];
      repository.find.mockResolvedValue(items as any);

      const result = await service.findByCategory('license_type', undefined, true);

      expect(result).toEqual(items);
      // Should NOT filter by isActive
      expect(repository.find).toHaveBeenCalledWith({
        where: { category: 'license_type', deletedAt: IsNull() },
        order: { sortOrder: 'ASC', label: 'ASC' },
      });
    });

    it('should include inactive items when includeInactive=true (with accountId)', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      await service.findByCategory('employee_department', 'acc-uuid', true);

      // Should NOT have isActive filter
      const andWhereCalls = qb.andWhere.mock.calls.map((c: any[]) => c[0] as string);
      expect(andWhereCalls).not.toContain('ri.isActive = true');
    });

    it('should use separate cache keys for includeInactive=true vs false', async () => {
      const activeOnly = [{ id: 'ri-1', category: 'x', value: 'a', label: 'A', isActive: true }];
      const allItems = [
        ...activeOnly,
        { id: 'ri-2', category: 'x', value: 'b', label: 'B', isActive: false },
      ];

      repository.find
        .mockResolvedValueOnce(activeOnly as any)
        .mockResolvedValueOnce(allItems as any);

      const result1 = await service.findByCategory('x', undefined, false);
      const result2 = await service.findByCategory('x', undefined, true);

      // Both should hit DB (different cache keys)
      expect(repository.find).toHaveBeenCalledTimes(2);
      expect(result1).toEqual(activeOnly);
      expect(result2).toEqual(allItems);
    });
  });

  // --------------------------------------------------------------------------
  // findAll
  // --------------------------------------------------------------------------

  describe('findAll', () => {
    it('should return paginated results ordered by category+sortOrder', async () => {
      const items = [
        { id: 'ri-1', category: 'license_type', value: 'lpc', label: 'LPC' },
        { id: 'ri-2', category: 'specialization', value: 'anxiety', label: 'Anxiety' },
      ];
      const total = 2;
      repository.findAndCount.mockResolvedValue([items as any, total]);

      const result = await service.findAll(1, 20);

      expect(result).toBeInstanceOf(PaginatedResponseDto);
      expect(result.data).toEqual(items);
      expect(result.meta.total).toBe(total);
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
      expect(repository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { category: 'ASC', sortOrder: 'ASC' },
      });
    });

    it('should calculate skip for page 2', async () => {
      repository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(2, 10);

      expect(repository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 10,
        take: 10,
        order: { category: 'ASC', sortOrder: 'ASC' },
      });
    });

    it('should use defaults when called without args', async () => {
      repository.findAndCount.mockResolvedValue([[], 0]);

      const result = await service.findAll();

      expect(repository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { category: 'ASC', sortOrder: 'ASC' },
      });
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
    });
  });

  // --------------------------------------------------------------------------
  // findById
  // --------------------------------------------------------------------------

  describe('findById', () => {
    it('should return item by ID', async () => {
      const item = { id: 'ri-uuid', category: 'license_type', value: 'lpc', label: 'LPC' };
      repository.findOne.mockResolvedValue(item as any);

      const result = await service.findById('ri-uuid');

      expect(result).toEqual(item);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'ri-uuid', deletedAt: IsNull() },
      });
    });

    it('should throw NotFoundException if not found', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.findById('bad-id')).rejects.toThrow(NotFoundException);
      await expect(service.findById('bad-id')).rejects.toThrow('Reference item bad-id not found');
    });
  });

  // --------------------------------------------------------------------------
  // create
  // --------------------------------------------------------------------------

  describe('create', () => {
    const baseDto = {
      category: 'license_type',
      value: 'lpc',
      label: 'Licensed Professional Counselor',
    };
    const actorId = 'actor-uuid';

    it('should create a reference item', async () => {
      const saved = {
        id: 'ri-uuid',
        ...baseDto,
        isActive: true,
        isSystem: false,
        sortOrder: 0,
        createdBy: actorId,
      };

      repository.findOne.mockResolvedValue(null);
      repository.create.mockReturnValue(saved as any);
      repository.save.mockResolvedValue(saved as any);

      const result = await service.create(baseDto, actorId);

      expect(result).toEqual(saved);
      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({ ...baseDto, createdBy: actorId }),
      );
      expect(repository.save).toHaveBeenCalledWith(saved);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'reference_item',
        entityId: saved.id,
        actorId,
        newValue: saved,
      });
    });

    it('should set default isActive=true, isSystem=false, sortOrder=0', async () => {
      const saved = {
        id: 'ri-uuid',
        ...baseDto,
        isActive: true,
        isSystem: false,
        sortOrder: 0,
        createdBy: actorId,
      };

      repository.findOne.mockResolvedValue(null);
      repository.create.mockReturnValue(saved as any);
      repository.save.mockResolvedValue(saved as any);

      await service.create(baseDto, actorId);

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          isActive: true,
          isSystem: false,
          sortOrder: 0,
          createdBy: actorId,
        }),
      );
    });

    it('should throw ConflictException when duplicate (category, value)', async () => {
      const existing = { id: 'existing-uuid', ...baseDto };
      repository.findOne.mockResolvedValue(existing as any);

      await expect(service.create(baseDto, actorId)).rejects.toThrow(ConflictException);
      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('should bust cache after creation', async () => {
      // Populate the cache first
      const cached = [{ id: 'ri-old', category: 'license_type', value: 'old', label: 'Old' }];
      repository.find.mockResolvedValue(cached as any);
      await service.findByCategory('license_type');
      expect(repository.find).toHaveBeenCalledTimes(1);

      // Create a new item — should clear the cache
      const saved = {
        id: 'ri-new',
        ...baseDto,
        isActive: true,
        isSystem: false,
        sortOrder: 0,
        createdBy: actorId,
      };
      repository.findOne.mockResolvedValue(null);
      repository.create.mockReturnValue(saved as any);
      repository.save.mockResolvedValue(saved as any);
      await service.create(baseDto, actorId);

      // Next findByCategory should hit DB again (cache was busted)
      const fresh = [...cached, saved];
      repository.find.mockResolvedValue(fresh as any);
      await service.findByCategory('license_type');
      expect(repository.find).toHaveBeenCalledTimes(2);
    });

    it('should create an account-scoped reference item when accountId is provided', async () => {
      const scopedDto = { ...baseDto, accountId: 'acc-uuid' };
      const saved = {
        id: 'ri-scoped',
        ...scopedDto,
        isActive: true,
        isSystem: false,
        sortOrder: 0,
        createdBy: actorId,
      };

      repository.findOne.mockResolvedValue(null);
      repository.create.mockReturnValue(saved as any);
      repository.save.mockResolvedValue(saved as any);

      const result = await service.create(scopedDto, actorId);

      expect(result.accountId).toBe('acc-uuid');
      // Duplicate check should include accountId in the where clause
      expect(repository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ accountId: 'acc-uuid' }),
        }),
      );
    });

    it('should check duplicates scoped by accountId (same value in different scope is allowed)', async () => {
      // Global item exists (accountId = NULL) but we are creating an account-scoped one
      // The duplicate check uses accountId in the where clause, so no conflict
      repository.findOne.mockResolvedValue(null); // no conflict found for this account scope
      const saved = {
        id: 'ri-scoped-new',
        ...baseDto,
        accountId: 'acc-uuid',
        isActive: true,
        isSystem: false,
        sortOrder: 0,
        createdBy: actorId,
      };
      repository.create.mockReturnValue(saved as any);
      repository.save.mockResolvedValue(saved as any);

      // Should NOT throw — different scope
      await expect(
        service.create({ ...baseDto, accountId: 'acc-uuid' }, actorId),
      ).resolves.not.toThrow();
    });

    it('should throw ConflictException for duplicate (category, value, accountId) within same scope', async () => {
      const scopedDto = { ...baseDto, accountId: 'acc-uuid' };
      const existing = { id: 'existing-uuid', ...scopedDto };
      repository.findOne.mockResolvedValue(existing as any);

      await expect(service.create(scopedDto, actorId)).rejects.toThrow(ConflictException);
      expect(repository.create).not.toHaveBeenCalled();
    });
  });

  // --------------------------------------------------------------------------
  // update
  // --------------------------------------------------------------------------

  describe('update', () => {
    const id = 'ri-uuid';
    const actorId = 'actor-uuid';
    const existing = {
      id,
      category: 'license_type',
      value: 'lpc',
      label: 'LPC',
      isSystem: false,
      isActive: true,
    };

    it('should update item and log old+new values', async () => {
      const dto = { label: 'Updated LPC' };
      const updated = { ...existing, ...dto, updatedBy: actorId };
      const oldSnapshot = { ...existing };

      repository.findOne.mockResolvedValue(existing as any);
      repository.save.mockResolvedValue(updated as any);

      const result = await service.update(id, dto, actorId);

      expect(result).toEqual(updated);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'reference_item',
          entityId: id,
          actorId,
          oldValue: oldSnapshot,
          newValue: updated,
        }),
      );
    });

    it('should throw NotFoundException if item not found', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.update('bad-id', { label: 'X' }, actorId)).rejects.toThrow(
        NotFoundException,
      );
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException if isSystem is in dto', async () => {
      repository.findOne.mockResolvedValue(existing as any);

      await expect(service.update(id, { isSystem: true } as any, actorId)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.update(id, { isSystem: true } as any, actorId)).rejects.toThrow(
        'isSystem cannot be changed after creation',
      );
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('should bust cache after update', async () => {
      // Populate the cache first
      repository.find.mockResolvedValue([existing as any]);
      await service.findByCategory('license_type');
      expect(repository.find).toHaveBeenCalledTimes(1);

      // Update — should clear the cache
      const updated = { ...existing, label: 'Updated', updatedBy: actorId };
      repository.findOne.mockResolvedValue(existing as any);
      repository.save.mockResolvedValue(updated as any);
      await service.update(id, { label: 'Updated' }, actorId);

      // Next findByCategory should hit DB again
      repository.find.mockResolvedValue([updated as any]);
      await service.findByCategory('license_type');
      expect(repository.find).toHaveBeenCalledTimes(2);
    });
  });

  // --------------------------------------------------------------------------
  // softDelete
  // --------------------------------------------------------------------------

  describe('softDelete', () => {
    const id = 'ri-uuid';
    const actorId = 'actor-uuid';

    it('should soft delete a non-system item', async () => {
      const item = { id, category: 'license_type', value: 'lpc', label: 'LPC', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);

      await service.softDelete(id, actorId);

      expect(repository.softDelete).toHaveBeenCalledWith(id);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'reference_item',
        entityId: id,
        actorId,
        oldValue: item,
      });
    });

    it('should throw NotFoundException if not found', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.softDelete('bad-id', actorId)).rejects.toThrow(NotFoundException);
      expect(repository.softDelete).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException for system items', async () => {
      const systemItem = {
        id,
        category: 'license_type',
        value: 'lpc',
        label: 'LPC',
        isSystem: true,
      };
      repository.findOne.mockResolvedValue(systemItem as any);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(BadRequestException);
      await expect(service.softDelete(id, actorId)).rejects.toThrow(
        'System reference items cannot be deleted',
      );
      expect(repository.softDelete).not.toHaveBeenCalled();
    });

    it('should bust cache after delete', async () => {
      const item = { id, category: 'license_type', value: 'lpc', label: 'LPC', isSystem: false };

      // Populate the cache
      repository.find.mockResolvedValue([item as any]);
      await service.findByCategory('license_type');
      expect(repository.find).toHaveBeenCalledTimes(1);

      // Delete — should clear the cache
      repository.findOne.mockResolvedValue(item as any);
      await service.softDelete(id, actorId);

      // Next findByCategory should hit DB again
      repository.find.mockResolvedValue([]);
      await service.findByCategory('license_type');
      expect(repository.find).toHaveBeenCalledTimes(2);
    });
  });

  // --------------------------------------------------------------------------
  // checkIsInUse (tested indirectly via softDelete — method is private)
  // --------------------------------------------------------------------------

  describe('checkIsInUse (via softDelete)', () => {
    const id = 'ri-uuid';
    const actorId = 'actor-uuid';

    it('should soft-delete when item is NOT in use', async () => {
      const item = { id, category: 'license_type', value: 'lpc', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([]); // empty = not in use

      await service.softDelete(id, actorId);

      expect(repository.softDelete).toHaveBeenCalledWith(id);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'DELETE', entityId: id }),
      );
    });

    it('should throw 409 when provider varchar column references item (license_type)', async () => {
      const item = { id, category: 'license_type', value: 'lpc', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      await expect(service.softDelete(id, actorId)).rejects.toThrow('in use');
      expect(repository.softDelete).not.toHaveBeenCalled();
    });

    it('should throw 409 when provider JSONB array contains item value (specialization)', async () => {
      const item = { id, category: 'specialization', value: 'anxiety', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      // Param must be a JSON array
      expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('specializations @>'), [
        JSON.stringify(['anxiety']),
      ]);
    });

    it('should throw 409 when employee mapped column references item (employee_department)', async () => {
      const item = { id, category: 'employee_department', value: 'engineering', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('employees WHERE department'),
        ['engineering'],
      );
    });

    it('should throw 409 when employee mapped column references item (employee_work_location → office_location)', async () => {
      const item = { id, category: 'employee_work_location', value: 'makati', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      // Must check office_location column, NOT custom_fields JSONB
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('employees WHERE office_location'),
        ['makati'],
      );
    });

    it('should throw 409 when employee entity mapped column references item (employee_entity)', async () => {
      const item = { id, category: 'employee_entity', value: 'holding_co', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      // Must check entity column, NOT custom_fields JSONB
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('employees WHERE entity'),
        ['holding_co'],
      );
    });

    it('should throw 409 when employee custom_fields JSONB contains item value (employee_cost_center)', async () => {
      const item = { id, category: 'employee_cost_center', value: 'cc_100', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      // Key is derived by stripping 'employee_' prefix → 'cost_center'
      expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('custom_fields @>'), [
        JSON.stringify({ cost_center: 'cc_100' }),
      ]);
    });

    it('should throw 409 when provider JSONB array contains item value (language)', async () => {
      const item = { id, category: 'language', value: 'filipino_tagalog', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('languages @>'), [
        JSON.stringify(['filipino_tagalog']),
      ]);
    });

    it('should throw 409 when provider JSONB array contains item value (dialect)', async () => {
      const item = { id, category: 'dialect', value: 'tagalog_metro_manila', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('dialects @>'), [
        JSON.stringify(['tagalog_metro_manila']),
      ]);
    });

    it('should throw 409 when account varchar column references item (account_type)', async () => {
      const item = { id, category: 'account_type', value: 'private_company', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('accounts WHERE account_type'),
        ['private_company'],
      );
    });

    it('should throw 409 when account varchar column references item (infomercials_format)', async () => {
      const item = { id, category: 'infomercials_format', value: 'email', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('accounts WHERE infomercials_format'),
        ['email'],
      );
    });

    it('should throw 409 when account_poc designation references item (poc_type)', async () => {
      const item = { id, category: 'poc_type', value: 'primary', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('account_pocs WHERE designation'),
        ['primary'],
      );
    });

    it('should throw 409 when contract program_type references item (eap_plan_type)', async () => {
      const item = { id, category: 'eap_plan_type', value: 'standard', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('contracts WHERE program_type'),
        ['standard'],
      );
    });

    it('should throw 409 when service_code category references item (service_code_category)', async () => {
      const item = { id, category: 'service_code_category', value: 'individual', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('service_codes WHERE category'),
        ['individual'],
      );
    });

    it('should throw 409 when contract nested JSONB contains modality value (modality)', async () => {
      const item = { id, category: 'modality', value: 'face_to_face', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining("alloc -> 'modalities'"),
        [JSON.stringify(['face_to_face'])],
      );
    });

    it('should allow delete when category has no known usage table (custom_flag)', async () => {
      const item = { id, category: 'custom_flag', value: 'x', isSystem: false };
      repository.findOne.mockResolvedValue(item as any);

      await service.softDelete(id, actorId);

      // No DB query should be issued for unmapped categories
      expect(dataSource.query).not.toHaveBeenCalled();
      expect(repository.softDelete).toHaveBeenCalledWith(id);
    });
  });

  // --------------------------------------------------------------------------
  // reorder
  // --------------------------------------------------------------------------

  describe('reorder', () => {
    const actorId = 'actor-uuid';
    const items = [
      { id: 'ri-1', sortOrder: 0 },
      { id: 'ri-2', sortOrder: 1 },
      { id: 'ri-3', sortOrder: 2 },
    ];

    it('should update sortOrder in a transaction', async () => {
      await service.reorder(items, actorId);

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(mockTransactionManager.update).toHaveBeenCalledTimes(items.length);
      expect(mockTransactionManager.update).toHaveBeenCalledWith(ReferenceItem, 'ri-1', {
        sortOrder: 0,
        updatedBy: actorId,
      });
      expect(mockTransactionManager.update).toHaveBeenCalledWith(ReferenceItem, 'ri-2', {
        sortOrder: 1,
        updatedBy: actorId,
      });
      expect(mockTransactionManager.update).toHaveBeenCalledWith(ReferenceItem, 'ri-3', {
        sortOrder: 2,
        updatedBy: actorId,
      });
    });

    it('should log bulk reorder audit', async () => {
      await service.reorder(items, actorId);

      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'reference_item',
        entityId: 'bulk-reorder',
        actorId,
        newValue: {
          action: 'reorder',
          itemCount: items.length,
          ids: items.map((i) => i.id),
        },
      });
    });

    it('should bust cache after reorder', async () => {
      const cached = [{ id: 'ri-1', category: 'license_type', value: 'lpc', label: 'LPC' }];

      // Populate the cache
      repository.find.mockResolvedValue(cached as any);
      await service.findByCategory('license_type');
      expect(repository.find).toHaveBeenCalledTimes(1);

      // Reorder — should clear the cache
      await service.reorder(items, actorId);

      // Next findByCategory should hit DB again
      repository.find.mockResolvedValue(cached as any);
      await service.findByCategory('license_type');
      expect(repository.find).toHaveBeenCalledTimes(2);
    });
  });
});
