import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { DataSource, IsNull, Repository } from 'typeorm';
import { CustomFieldsService } from './custom-fields.service';
import { CustomFieldDefinition } from '@/database/entities/custom-field-definition.entity';
import { AuditService } from '../audit/audit.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';

describe('CustomFieldsService', () => {
  let service: CustomFieldsService;
  let repository: jest.Mocked<Repository<CustomFieldDefinition>>;
  let auditService: jest.Mocked<Partial<AuditService>>;
  let dataSource: { query: jest.Mock };

  const actorId = 'actor-uuid';
  const accountId = 'acc-uuid';

  const mockField: Partial<CustomFieldDefinition> = {
    id: 'cf-uuid',
    accountId,
    formTarget: 'employee',
    fieldKey: 'department',
    label: 'Department',
    fieldType: 'select',
    isActive: true,
    isSystem: true,
    sortOrder: 0,
    mappedColumn: 'department',
  };

  beforeEach(async () => {
    const mockRepository = createMockRepository();
    const mockAudit = createMockAuditService();

    dataSource = { query: jest.fn().mockResolvedValue([{ count: 0 }]) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomFieldsService,
        { provide: getRepositoryToken(CustomFieldDefinition), useValue: mockRepository },
        { provide: AuditService, useValue: mockAudit },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();

    service = module.get<CustomFieldsService>(CustomFieldsService);
    repository = module.get(getRepositoryToken(CustomFieldDefinition));
    auditService = module.get(AuditService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // --------------------------------------------------------------------------
  // findByAccountAndTarget
  // --------------------------------------------------------------------------

  describe('findByAccountAndTarget', () => {
    it('should query with correct filters for active-only (default)', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([mockField]),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      const result = await service.findByAccountAndTarget(accountId, 'employee');

      expect(result).toEqual([mockField]);
      expect(qb.where).toHaveBeenCalledWith('cfd.formTarget = :formTarget', {
        formTarget: 'employee',
      });
      expect(qb.andWhere).toHaveBeenCalledWith('cfd.deletedAt IS NULL');
      expect(qb.andWhere).toHaveBeenCalledWith(
        '(cfd.accountId = :accountId OR cfd.accountId IS NULL)',
        { accountId },
      );
      // Should filter active only
      expect(qb.andWhere).toHaveBeenCalledWith('cfd.isActive = true');
    });

    it('should include inactive items when includeInactive=true', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([mockField]),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      await service.findByAccountAndTarget(accountId, 'employee', true);

      // Should NOT have been called with isActive filter
      const andWhereCalls = qb.andWhere.mock.calls.map((c) => c[0]);
      expect(andWhereCalls).not.toContain('cfd.isActive = true');
    });

    it('should order by sortOrder ASC then label ASC', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      await service.findByAccountAndTarget(accountId, 'employee');

      expect(qb.orderBy).toHaveBeenCalledWith('cfd.sortOrder', 'ASC');
      expect(qb.addOrderBy).toHaveBeenCalledWith('cfd.label', 'ASC');
    });

    it('should return empty array when no definitions exist', async () => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      const result = await service.findByAccountAndTarget(accountId, 'employee');

      expect(result).toEqual([]);
    });
  });

  // --------------------------------------------------------------------------
  // findById
  // --------------------------------------------------------------------------

  describe('findById', () => {
    it('should return a field definition by ID', async () => {
      repository.findOne.mockResolvedValue(mockField as any);

      const result = await service.findById('cf-uuid');

      expect(result).toEqual(mockField);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'cf-uuid', deletedAt: IsNull() },
      });
    });

    it('should throw NotFoundException if not found', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.findById('bad-id')).rejects.toThrow(NotFoundException);
    });
  });

  // --------------------------------------------------------------------------
  // create
  // --------------------------------------------------------------------------

  describe('create', () => {
    const createDto = {
      accountId,
      formTarget: 'employee',
      label: 'Cost Center',
      fieldType: 'text' as const,
    };

    it('should create a custom field with auto-generated fieldKey', async () => {
      repository.findOne.mockResolvedValue(null); // no conflict
      const saved = {
        id: 'cf-new',
        ...createDto,
        fieldKey: 'cost_center',
        isActive: true,
        isSystem: false,
        sortOrder: 0,
        mappedColumn: null,
        createdBy: actorId,
      };
      repository.create.mockReturnValue(saved as any);
      repository.save.mockResolvedValue(saved as any);

      const result = await service.create(createDto, actorId);

      expect(result.fieldKey).toBe('cost_center');
      expect(result.isSystem).toBe(false);
      expect(result.mappedColumn).toBeNull();
      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          fieldKey: 'cost_center',
          isSystem: false,
          mappedColumn: null,
        }),
      );
    });

    it('should slugify label with spaces and special chars', async () => {
      repository.findOne.mockResolvedValue(null);
      repository.create.mockImplementation((dto) => dto as any);
      repository.save.mockImplementation((entity) =>
        Promise.resolve({ id: 'cf-new', ...entity } as any),
      );

      await service.create({ ...createDto, label: 'My Custom Field!!' }, actorId);

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({ fieldKey: 'my_custom_field' }),
      );
    });

    it('should throw ConflictException on duplicate fieldKey within same account+formTarget', async () => {
      repository.findOne.mockResolvedValue(mockField as any);

      await expect(service.create(createDto, actorId)).rejects.toThrow(ConflictException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('should always set isSystem=false for new fields', async () => {
      repository.findOne.mockResolvedValue(null);
      repository.create.mockImplementation((dto) => dto as any);
      repository.save.mockImplementation((entity) =>
        Promise.resolve({ id: 'cf-new', ...entity } as any),
      );

      await service.create(createDto, actorId);

      expect(repository.create).toHaveBeenCalledWith(expect.objectContaining({ isSystem: false }));
    });

    it('should always set mappedColumn=null for new fields', async () => {
      repository.findOne.mockResolvedValue(null);
      repository.create.mockImplementation((dto) => dto as any);
      repository.save.mockImplementation((entity) =>
        Promise.resolve({ id: 'cf-new', ...entity } as any),
      );

      await service.create(createDto, actorId);

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({ mappedColumn: null }),
      );
    });

    it('should log an audit event on creation', async () => {
      repository.findOne.mockResolvedValue(null);
      const saved = { id: 'cf-new', ...createDto, fieldKey: 'cost_center' };
      repository.create.mockReturnValue(saved as any);
      repository.save.mockResolvedValue(saved as any);

      await service.create(createDto, actorId);

      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'custom_field_definition',
        entityId: 'cf-new',
        actorId,
        newValue: saved,
      });
    });
  });

  // --------------------------------------------------------------------------
  // update
  // --------------------------------------------------------------------------

  describe('update', () => {
    it('should update label and isActive', async () => {
      const existing = { ...mockField, isSystem: false } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(existing as any);
      repository.save.mockImplementation((entity) => Promise.resolve(entity as any));

      // Mock QueryBuilder for uniqueness check
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      const result = await service.update(
        'cf-uuid',
        { label: 'Updated Dept', isActive: false },
        actorId,
      );

      expect(result.label).toBe('Updated Dept');
      expect(result.isActive).toBe(false);
    });

    it('should auto-update fieldKey when label changes on non-system fields', async () => {
      const existing = {
        ...mockField,
        isSystem: false,
        fieldKey: 'department',
      } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(existing as any);
      repository.save.mockImplementation((entity) => Promise.resolve(entity as any));

      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      const result = await service.update('cf-uuid', { label: 'New Name' }, actorId);

      expect(result.fieldKey).toBe('new_name');
    });

    it('should NOT update fieldKey for system fields (label only)', async () => {
      const existing = {
        ...mockField,
        isSystem: true,
        fieldKey: 'department',
      } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(existing as any);
      repository.save.mockImplementation((entity) => Promise.resolve(entity as any));

      const result = await service.update('cf-uuid', { label: 'Renamed Department' }, actorId);

      expect(result.label).toBe('Renamed Department');
      expect(result.fieldKey).toBe('department'); // unchanged
    });

    it('should allow toggling isActive on system fields', async () => {
      const existing = { ...mockField, isSystem: true, isActive: true } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(existing as any);
      repository.save.mockImplementation((entity) => Promise.resolve(entity as any));

      const result = await service.update('cf-uuid', { isActive: false }, actorId);

      expect(result.isActive).toBe(false);
    });

    it('should allow changing fieldType on system fields', async () => {
      const existing = {
        ...mockField,
        isSystem: true,
        fieldType: 'select',
      } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(existing as any);
      repository.save.mockImplementation((entity) => Promise.resolve(entity as any));

      const result = await service.update('cf-uuid', { fieldType: 'text' }, actorId);

      expect(result.fieldType).toBe('text');
    });

    it('should allow changing fieldType on non-system fields', async () => {
      const existing = {
        ...mockField,
        isSystem: false,
        fieldType: 'text',
      } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(existing as any);
      repository.save.mockImplementation((entity) => Promise.resolve(entity as any));

      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      const result = await service.update(
        'cf-uuid',
        { label: 'Updated', fieldType: 'select' },
        actorId,
      );

      expect(result.fieldType).toBe('select');
    });

    it('should throw NotFoundException if field not found', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.update('bad-id', { label: 'X' }, actorId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw ConflictException if new fieldKey conflicts', async () => {
      const existing = {
        ...mockField,
        isSystem: false,
      } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(existing as any);

      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue({ id: 'other-cf' }), // conflict!
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      await expect(
        service.update('cf-uuid', { label: 'Conflicting Name' }, actorId),
      ).rejects.toThrow(ConflictException);
    });

    it('should log audit event with old and new values', async () => {
      const existing = { ...mockField, isSystem: false } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(existing as any);
      repository.save.mockImplementation((entity) => Promise.resolve(entity as any));

      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);

      await service.update('cf-uuid', { label: 'Updated' }, actorId);

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'custom_field_definition',
          entityId: 'cf-uuid',
          actorId,
        }),
      );
    });
  });

  // --------------------------------------------------------------------------
  // softDelete
  // --------------------------------------------------------------------------

  describe('softDelete', () => {
    it('should soft-delete a non-system field', async () => {
      const field = { ...mockField, isSystem: false } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(field as any);
      dataSource.query.mockResolvedValueOnce([{ exists: false }]);

      await service.softDelete('cf-uuid', actorId);

      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('EXISTS'),
        expect.any(Array),
      );
      expect(repository.softDelete).toHaveBeenCalledWith('cf-uuid');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'custom_field_definition',
        entityId: 'cf-uuid',
        actorId,
        oldValue: field,
      });
    });

    it('should throw BadRequestException for system fields', async () => {
      const field = { ...mockField, isSystem: true } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(field as any);

      await expect(service.softDelete('cf-uuid', actorId)).rejects.toThrow(BadRequestException);
      await expect(service.softDelete('cf-uuid', actorId)).rejects.toThrow(
        'System fields cannot be deleted',
      );
      expect(repository.softDelete).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException if field not found', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.softDelete('bad-id', actorId)).rejects.toThrow(NotFoundException);
    });
  });

  // --------------------------------------------------------------------------
  // checkIsInUse (via softDelete)
  // --------------------------------------------------------------------------

  describe('checkIsInUse (via softDelete)', () => {
    it('should throw ConflictException when mapped-column field is in use', async () => {
      const field = { ...mockField, isSystem: false } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(field as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete('cf-uuid', actorId)).rejects.toThrow(ConflictException);
      await expect(service.softDelete('cf-uuid', actorId)).rejects.toThrow('in use');
      expect(repository.softDelete).not.toHaveBeenCalled();
    });

    it('should throw ConflictException when JSONB dynamic field is in use', async () => {
      const dynamicField = {
        id: 'cf-dyn',
        accountId,
        formTarget: 'employee',
        fieldKey: 'team',
        label: 'Team',
        fieldType: 'select' as const,
        isActive: true,
        isSystem: false,
        sortOrder: 0,
        mappedColumn: null,
      } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(dynamicField as any);
      dataSource.query.mockResolvedValue([{ exists: true }]);

      await expect(service.softDelete('cf-dyn', actorId)).rejects.toThrow(ConflictException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('custom_fields'), [
        'team',
        accountId,
      ]);
    });

    it('should soft-delete when mapped-column field is NOT in use', async () => {
      const field = { ...mockField, isSystem: false } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(field as any);
      dataSource.query.mockResolvedValue([{ exists: false }]);

      await service.softDelete('cf-uuid', actorId);

      expect(repository.softDelete).toHaveBeenCalledWith('cf-uuid');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'DELETE', entityId: 'cf-uuid', actorId }),
      );
    });

    it('should soft-delete when JSONB dynamic field is NOT in use', async () => {
      const dynamicField = {
        id: 'cf-dyn',
        accountId,
        formTarget: 'employee',
        fieldKey: 'team',
        label: 'Team',
        fieldType: 'select' as const,
        isActive: true,
        isSystem: false,
        sortOrder: 0,
        mappedColumn: null,
      } as CustomFieldDefinition;
      repository.findOne.mockResolvedValue(dynamicField as any);
      dataSource.query.mockResolvedValue([{ exists: false }]);

      await service.softDelete('cf-dyn', actorId);

      expect(repository.softDelete).toHaveBeenCalledWith('cf-dyn');
    });
  });

  // --------------------------------------------------------------------------
  // getUsageCounts
  // --------------------------------------------------------------------------

  describe('getUsageCounts', () => {
    const setupQb = (fields: Partial<CustomFieldDefinition>[]) => {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(fields),
      };
      (repository.createQueryBuilder as jest.Mock).mockReturnValue(qb);
    };

    it('should run only 1 query for mapped columns (UNION ALL)', async () => {
      const deptField = { ...mockField, fieldKey: 'department', mappedColumn: 'department' };
      const divField = {
        ...mockField,
        id: 'cf-div',
        fieldKey: 'division',
        mappedColumn: 'division',
        fieldType: 'select' as const,
      };
      setupQb([deptField, divField]);

      // Single UNION ALL query returns per-value breakdown
      dataSource.query.mockResolvedValueOnce([
        { field_key: 'department', option_value: 'hr', count: 3 },
        { field_key: 'department', option_value: 'eng', count: 7 },
        { field_key: 'division', option_value: 'ops', count: 2 },
      ]);

      const result = await service.getUsageCounts(accountId, 'employee');

      // Only 1 dataSource.query call (the UNION ALL)
      expect(dataSource.query).toHaveBeenCalledTimes(1);
      expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('UNION ALL'), [
        accountId,
      ]);

      // Field counts = sum of option counts
      expect(result.fields.department).toBe(10);
      expect(result.fields.division).toBe(2);

      // Option counts
      expect(result.options['employee_department::hr']).toBe(3);
      expect(result.options['employee_department::eng']).toBe(7);
      expect(result.options['employee_division::ops']).toBe(2);
    });

    it('should run only 1 query for JSONB dynamic fields', async () => {
      const teamField = {
        id: 'cf-team',
        accountId,
        formTarget: 'employee',
        fieldKey: 'team',
        label: 'Team',
        fieldType: 'select' as const,
        isActive: true,
        isSystem: false,
        sortOrder: 5,
        mappedColumn: null,
      };
      setupQb([teamField]);

      dataSource.query.mockResolvedValueOnce([
        { field_key: 'team', option_value: 'alpha', count: 4 },
        { field_key: 'team', option_value: 'beta', count: 1 },
      ]);

      const result = await service.getUsageCounts(accountId, 'employee');

      expect(dataSource.query).toHaveBeenCalledTimes(1);
      expect(dataSource.query).toHaveBeenCalledWith(expect.stringContaining('jsonb_each_text'), [
        accountId,
        ['team'],
      ]);
      expect(result.fields.team).toBe(5);
      expect(result.options['employee_team::alpha']).toBe(4);
      expect(result.options['employee_team::beta']).toBe(1);
    });

    it('should run 2 queries max when both mapped and dynamic fields exist', async () => {
      const mapped = { ...mockField, fieldKey: 'department', mappedColumn: 'department' };
      const dynamic = {
        id: 'cf-dyn',
        accountId,
        formTarget: 'employee',
        fieldKey: 'team',
        label: 'Team',
        fieldType: 'text' as const,
        isActive: true,
        isSystem: false,
        sortOrder: 5,
        mappedColumn: null,
      };
      setupQb([mapped, dynamic]);

      dataSource.query
        .mockResolvedValueOnce([{ field_key: 'department', option_value: 'hr', count: 3 }]) // mapped UNION
        .mockResolvedValueOnce([{ field_key: 'team', option_value: 'hello', count: 1 }]); // JSONB

      const result = await service.getUsageCounts(accountId, 'employee');

      expect(dataSource.query).toHaveBeenCalledTimes(2);
      expect(result.fields.department).toBe(3);
      expect(result.fields.team).toBe(1);
    });

    it('should not populate option counts for text-type fields', async () => {
      const textField = {
        id: 'cf-text',
        accountId,
        formTarget: 'employee',
        fieldKey: 'notes',
        label: 'Notes',
        fieldType: 'text' as const,
        isActive: true,
        isSystem: false,
        sortOrder: 5,
        mappedColumn: null,
      };
      setupQb([textField]);

      dataSource.query.mockResolvedValueOnce([
        { field_key: 'notes', option_value: 'some text', count: 2 },
      ]);

      const result = await service.getUsageCounts(accountId, 'employee');

      expect(result.fields.notes).toBe(2);
      // Text fields should NOT have option-level counts
      expect(Object.keys(result.options)).toHaveLength(0);
    });

    it('should return zero for fields with no usage', async () => {
      const emptyField = { ...mockField, fieldKey: 'department', mappedColumn: 'department' };
      setupQb([emptyField]);

      dataSource.query.mockResolvedValueOnce([]); // no rows

      const result = await service.getUsageCounts(accountId, 'employee');

      expect(result.fields.department).toBe(0);
    });

    it('should return empty counts when no fields exist', async () => {
      setupQb([]);

      const result = await service.getUsageCounts(accountId, 'employee');

      expect(dataSource.query).not.toHaveBeenCalled();
      expect(result.fields).toEqual({});
      expect(result.options).toEqual({});
    });
  });
});
