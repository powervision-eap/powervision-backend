import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { Repository, IsNull } from 'typeorm';
import { ServiceCodesService } from './service-codes.service';
import { ServiceCode } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { PaginatedResponseDto } from '@/common/dto';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';

describe('ServiceCodesService', () => {
  let service: ServiceCodesService;
  let repository: jest.Mocked<Repository<ServiceCode>>;
  let auditService: jest.Mocked<Partial<AuditService>>;

  beforeEach(async () => {
    const mockRepository = createMockRepository();
    const mockAudit = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ServiceCodesService,
        { provide: getRepositoryToken(ServiceCode), useValue: mockRepository },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<ServiceCodesService>(ServiceCodesService);
    repository = module.get(getRepositoryToken(ServiceCode));
    auditService = module.get(AuditService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    function makeMockQb(rows: unknown[], total: number) {
      const qb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([rows, total]),
      };
      repository.createQueryBuilder = jest.fn().mockReturnValue(qb);
      return qb;
    }

    it('should return paginated service codes ordered by code', async () => {
      const serviceCodes = [
        { id: 'sc-1', code: 'EAP001', name: 'Counseling' },
        { id: 'sc-2', code: 'EAP002', name: 'Consultation' },
      ];
      const qb = makeMockQb(serviceCodes, 2);

      const result = await service.findAll(1, 20);

      expect(result).toBeInstanceOf(PaginatedResponseDto);
      expect(result.data).toEqual(serviceCodes);
      expect(result.meta.total).toBe(2);
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(20);
    });

    it('should calculate skip correctly for page 2', async () => {
      const qb = makeMockQb([], 0);

      await service.findAll(2, 10);

      expect(qb.skip).toHaveBeenCalledWith(10);
      expect(qb.take).toHaveBeenCalledWith(10);
    });

    it('should use default page 1 and limit 20 when called without arguments', async () => {
      const qb = makeMockQb([], 0);

      const result = await service.findAll();

      expect(qb.skip).toHaveBeenCalledWith(0);
      expect(qb.take).toHaveBeenCalledWith(20);
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
    });

    it('should apply search filter when provided', async () => {
      const qb = makeMockQb([], 0);

      await service.findAll(1, 20, 'counsel');

      expect(qb.andWhere).toHaveBeenCalledWith(
        '(LOWER(sc.name) LIKE :search OR LOWER(sc.code) LIKE :search)',
        { search: '%counsel%' },
      );
    });

    it('should apply category filter when provided', async () => {
      const qb = makeMockQb([], 0);

      await service.findAll(1, 20, undefined, ['individual']);

      expect(qb.andWhere).toHaveBeenCalledWith('sc.category IN (:...categories)', {
        categories: ['individual'],
      });
    });

    it('should apply both search and category filters together', async () => {
      const qb = makeMockQb([], 0);

      await service.findAll(1, 20, 'counsel', ['individual', 'organizational']);

      expect(qb.andWhere).toHaveBeenCalledWith(
        '(LOWER(sc.name) LIKE :search OR LOWER(sc.code) LIKE :search)',
        { search: '%counsel%' },
      );
      expect(qb.andWhere).toHaveBeenCalledWith('sc.category IN (:...categories)', {
        categories: ['individual', 'organizational'],
      });
    });
  });

  describe('findById', () => {
    it('should return service code by ID', async () => {
      const serviceCode = { id: 'sc-uuid', code: 'EAP001', name: 'Counseling' };
      repository.findOne.mockResolvedValue(serviceCode as any);

      const result = await service.findById('sc-uuid');

      expect(result).toEqual(serviceCode);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'sc-uuid', deletedAt: IsNull() },
      });
    });

    it('should throw NotFoundException if service code not found', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.findById('invalid-uuid')).rejects.toThrow(NotFoundException);
      await expect(service.findById('invalid-uuid')).rejects.toThrow(
        'Service code invalid-uuid not found',
      );
    });
  });

  describe('findByCode', () => {
    it('should return service code by code string', async () => {
      const serviceCode = { id: 'sc-uuid', code: 'EAP001', name: 'Counseling' };
      repository.findOne.mockResolvedValue(serviceCode as any);

      const result = await service.findByCode('EAP001');

      expect(result).toEqual(serviceCode);
      expect(repository.findOne).toHaveBeenCalledWith({ where: { code: 'EAP001' } });
    });

    it('should return null when code not found', async () => {
      repository.findOne.mockResolvedValue(null);

      const result = await service.findByCode('NONEXISTENT');

      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('should create a new service code', async () => {
      const dto = {
        code: 'EAP001',
        name: 'Counseling',
        category: 'Mental Health',
        isBillable: true,
        isActive: true,
      };
      const actorId = 'actor-uuid';
      const createdCode = { id: 'sc-uuid', ...dto, createdBy: actorId };

      repository.findOne.mockResolvedValue(null);
      repository.create.mockReturnValue(createdCode as any);
      repository.save.mockResolvedValue(createdCode as any);

      const result = await service.create(dto, actorId);

      expect(result).toEqual(createdCode);
      expect(repository.findOne).toHaveBeenCalledWith({ where: { code: dto.code } });
      expect(repository.create).toHaveBeenCalledWith({ ...dto, createdBy: actorId });
      expect(repository.save).toHaveBeenCalledWith(createdCode);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'service_code',
        entityId: createdCode.id,
        actorId,
        newValue: createdCode,
      });
    });

    it('should throw ConflictException if code already exists', async () => {
      const dto = {
        code: 'EAP001',
        name: 'Counseling',
        category: 'Mental Health',
      };
      const actorId = 'actor-uuid';
      const existingCode = { id: 'existing-uuid', code: 'EAP001' };

      repository.findOne.mockResolvedValue(existingCode as any);

      await expect(service.create(dto, actorId)).rejects.toThrow(ConflictException);
      await expect(service.create(dto, actorId)).rejects.toThrow(
        'Service code "EAP001" already exists',
      );
      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should update an existing service code', async () => {
      const id = 'sc-uuid';
      const dto = { name: 'Updated Counseling', category: 'Mental Health Updated' };
      const actorId = 'actor-uuid';
      const existingCode = { id, code: 'EAP001', name: 'Counseling', category: 'Mental Health' };
      const updatedCode = { ...existingCode, ...dto, updatedBy: actorId };

      repository.findOne.mockResolvedValue(existingCode as any);
      repository.save.mockResolvedValue(updatedCode as any);

      const result = await service.update(id, dto, actorId);

      expect(result).toEqual(updatedCode);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id, deletedAt: IsNull() },
      });
      expect(repository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'service_code',
          entityId: id,
          actorId,
          newValue: updatedCode,
        }),
      );
    });

    it('should throw NotFoundException if service code not found', async () => {
      const id = 'invalid-uuid';
      const dto = { name: 'Updated Name' };
      const actorId = 'actor-uuid';

      repository.findOne.mockResolvedValue(null);

      await expect(service.update(id, dto, actorId)).rejects.toThrow(NotFoundException);
      expect(repository.save).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });

    it('should throw ConflictException if updated code conflicts with an existing record', async () => {
      const id = 'sc-uuid';
      const existingCode = { id, code: 'EAP001', name: 'Counseling' };
      const conflictCode = { id: 'other-uuid', code: 'EAP002' };
      const actorId = 'actor-uuid';

      // findOne is called twice: once for findById, once for conflict check
      repository.findOne
        .mockResolvedValueOnce(existingCode as any)
        .mockResolvedValueOnce(conflictCode as any);

      await expect(service.update(id, { code: 'EAP002' }, actorId)).rejects.toThrow(
        ConflictException,
      );
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('should skip conflict check when code is unchanged', async () => {
      const id = 'sc-uuid';
      const existingCode = { id, code: 'EAP001', name: 'Counseling' };
      const updatedCode = { ...existingCode, name: 'Updated Counseling', updatedBy: 'actor-uuid' };
      const actorId = 'actor-uuid';

      repository.findOne.mockResolvedValueOnce(existingCode as any);
      repository.save.mockResolvedValue(updatedCode as any);

      const result = await service.update(
        id,
        { code: 'EAP001', name: 'Updated Counseling' },
        actorId,
      );

      // Only one findOne call (findById), no conflict-check call
      expect(repository.findOne).toHaveBeenCalledTimes(1);
      expect(repository.save).toHaveBeenCalled();
      expect(result.name).toBe('Updated Counseling');
    });

    it('should skip conflict check when code is not in dto', async () => {
      const id = 'sc-uuid';
      const existingCode = { id, code: 'EAP001', name: 'Counseling' };
      const updatedCode = { ...existingCode, name: 'Updated Name', updatedBy: 'actor-uuid' };
      const actorId = 'actor-uuid';

      repository.findOne.mockResolvedValueOnce(existingCode as any);
      repository.save.mockResolvedValue(updatedCode as any);

      await service.update(id, { name: 'Updated Name' }, actorId);

      // Only one findOne call (findById), no conflict check
      expect(repository.findOne).toHaveBeenCalledTimes(1);
      expect(repository.save).toHaveBeenCalled();
    });

    it('should allow update when new code does not conflict', async () => {
      const id = 'sc-uuid';
      const existingCode = { id, code: 'EAP001', name: 'Counseling' };
      const updatedCode = { ...existingCode, code: 'EAP003', updatedBy: 'actor-uuid' };
      const actorId = 'actor-uuid';

      repository.findOne
        .mockResolvedValueOnce(existingCode as any) // findById
        .mockResolvedValueOnce(null); // conflict check → no conflict
      repository.save.mockResolvedValue(updatedCode as any);

      const result = await service.update(id, { code: 'EAP003' }, actorId);

      expect(repository.save).toHaveBeenCalled();
      expect(result.code).toBe('EAP003');
    });
  });

  describe('softDelete', () => {
    it('should soft delete a service code', async () => {
      const id = 'sc-uuid';
      const actorId = 'actor-uuid';
      const serviceCode = { id, code: 'EAP001', name: 'Counseling' };

      repository.findOne.mockResolvedValue(serviceCode as any);
      repository.softDelete.mockResolvedValue({ affected: 1 } as any);

      await service.softDelete(id, actorId);

      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id, deletedAt: IsNull() },
      });
      expect(repository.softDelete).toHaveBeenCalledWith(id);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'service_code',
        entityId: id,
        actorId,
        oldValue: serviceCode,
      });
    });

    it('should throw NotFoundException if service code not found', async () => {
      const id = 'invalid-uuid';
      const actorId = 'actor-uuid';

      repository.findOne.mockResolvedValue(null);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(NotFoundException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });
  });
});
