import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { Repository, IsNull } from 'typeorm';
import { CategorySetsService } from './category-sets.service';
import { CategorySet } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';

describe('CategorySetsService', () => {
  let service: CategorySetsService;
  let repository: jest.Mocked<Repository<CategorySet>>;
  let auditService: jest.Mocked<Partial<AuditService>>;

  beforeEach(async () => {
    const mockRepository = createMockRepository();
    const mockAudit = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategorySetsService,
        { provide: getRepositoryToken(CategorySet), useValue: mockRepository },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<CategorySetsService>(CategorySetsService);
    repository = module.get(getRepositoryToken(CategorySet));
    auditService = module.get(AuditService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return all non-deleted category sets ordered by name', async () => {
      const categorySets = [
        { id: 'set-1', name: 'Categories A', code: 'CAT_A' },
        { id: 'set-2', name: 'Categories B', code: 'CAT_B' },
      ];
      repository.find.mockResolvedValue(categorySets as any);

      const result = await service.findAll();

      expect(result).toEqual(categorySets);
      expect(repository.find).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        order: { name: 'ASC' },
      });
    });
  });

  describe('findById', () => {
    it('should return category set by ID', async () => {
      const categorySet = { id: 'set-uuid', name: 'Issue Categories', code: 'ISSUE_CAT' };
      repository.findOne.mockResolvedValue(categorySet as any);

      const result = await service.findById('set-uuid');

      expect(result).toEqual(categorySet);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id: 'set-uuid', deletedAt: IsNull() },
      });
    });

    it('should throw NotFoundException if category set not found', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.findById('invalid-uuid')).rejects.toThrow(NotFoundException);
      await expect(service.findById('invalid-uuid')).rejects.toThrow(
        'Category set invalid-uuid not found',
      );
    });
  });

  describe('create', () => {
    it('should create a new category set', async () => {
      const dto = {
        name: 'Issue Categories',
        code: 'ISSUE_CAT',
        description: 'Categories for case issues',
      };
      const actorId = 'actor-uuid';
      const createdSet = { id: 'set-uuid', ...dto, createdBy: actorId };

      repository.findOne.mockResolvedValue(null); // No existing set with same code
      repository.create.mockReturnValue(createdSet as any);
      repository.save.mockResolvedValue(createdSet as any);

      const result = await service.create(dto, actorId);

      expect(result).toEqual(createdSet);
      expect(repository.findOne).toHaveBeenCalledWith({ where: { code: dto.code } });
      expect(repository.create).toHaveBeenCalledWith({ ...dto, createdBy: actorId });
      expect(repository.save).toHaveBeenCalledWith(createdSet);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'category_set',
        entityId: createdSet.id,
        actorId,
        newValue: createdSet,
      });
    });

    it('should throw ConflictException if code already exists', async () => {
      const dto = {
        name: 'Issue Categories',
        code: 'ISSUE_CAT',
        description: 'Categories for case issues',
      };
      const actorId = 'actor-uuid';
      const existingSet = { id: 'existing-uuid', code: 'ISSUE_CAT' };

      repository.findOne.mockResolvedValue(existingSet as any);

      await expect(service.create(dto, actorId)).rejects.toThrow(ConflictException);
      await expect(service.create(dto, actorId)).rejects.toThrow(
        'Category set code "ISSUE_CAT" already exists',
      );
      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should update an existing category set', async () => {
      const id = 'set-uuid';
      const dto = {
        name: 'Updated Name',
        description: 'Updated description',
      };
      const actorId = 'actor-uuid';
      const existingSet = { id, name: 'Old Name', code: 'ISSUE_CAT' };
      const updatedSet = { ...existingSet, ...dto, updatedBy: actorId };

      repository.findOne.mockResolvedValue(existingSet as any);
      repository.save.mockResolvedValue(updatedSet as any);

      const result = await service.update(id, dto, actorId);

      expect(result).toEqual(updatedSet);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id, deletedAt: IsNull() },
      });
      expect(repository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'category_set',
        entityId: id,
        actorId,
        newValue: updatedSet,
      });
    });

    it('should throw NotFoundException if category set not found', async () => {
      const id = 'invalid-uuid';
      const dto = { name: 'Updated Name' };
      const actorId = 'actor-uuid';

      repository.findOne.mockResolvedValue(null);

      await expect(service.update(id, dto, actorId)).rejects.toThrow(NotFoundException);
      expect(repository.save).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should soft delete a category set', async () => {
      const id = 'set-uuid';
      const actorId = 'actor-uuid';
      const categorySet = { id, name: 'Issue Categories', code: 'ISSUE_CAT' };

      repository.findOne.mockResolvedValue(categorySet as any);
      repository.softDelete.mockResolvedValue({ affected: 1 } as any);

      await service.remove(id, actorId);

      expect(repository.findOne).toHaveBeenCalledWith({
        where: { id, deletedAt: IsNull() },
      });
      expect(repository.softDelete).toHaveBeenCalledWith(id);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'category_set',
        entityId: id,
        actorId,
        oldValue: categorySet,
      });
    });

    it('should throw NotFoundException if category set not found', async () => {
      const id = 'invalid-uuid';
      const actorId = 'actor-uuid';

      repository.findOne.mockResolvedValue(null);

      await expect(service.remove(id, actorId)).rejects.toThrow(NotFoundException);
      expect(repository.softDelete).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });
  });
});
