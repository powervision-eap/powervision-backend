import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { Repository, IsNull } from 'typeorm';
import { ProblemCategoriesService } from './problem-categories.service';
import { ProblemCategory, ProblemSubcategory } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { PaginatedResponseDto } from '@/common/dto';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';

describe('ProblemCategoriesService', () => {
  let service: ProblemCategoriesService;
  let categoryRepository: jest.Mocked<Repository<ProblemCategory>>;
  let subcategoryRepository: jest.Mocked<Repository<ProblemSubcategory>>;
  let auditService: jest.Mocked<Partial<AuditService>>;

  beforeEach(async () => {
    const mockCategoryRepository = createMockRepository();
    const mockSubcategoryRepository = createMockRepository();
    const mockAudit = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProblemCategoriesService,
        { provide: getRepositoryToken(ProblemCategory), useValue: mockCategoryRepository },
        { provide: getRepositoryToken(ProblemSubcategory), useValue: mockSubcategoryRepository },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<ProblemCategoriesService>(ProblemCategoriesService);
    categoryRepository = module.get(getRepositoryToken(ProblemCategory));
    subcategoryRepository = module.get(getRepositoryToken(ProblemSubcategory));
    auditService = module.get(AuditService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return paginated issue categories ordered by sequence and name', async () => {
      const categories = [
        { id: 'cat-1', code: 'PERSONAL', name: 'Personal Issues', sequence: 0 },
        { id: 'cat-2', code: 'WORK', name: 'Work Issues', sequence: 1 },
      ];
      const total = 2;
      categoryRepository.findAndCount.mockResolvedValue([categories as any, total]);

      const result = await service.findAll(1, 20);

      expect(result).toBeInstanceOf(PaginatedResponseDto);
      expect(result.data).toEqual(categories);
      expect(result.meta.total).toBe(total);
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
      expect(categoryRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        relations: ['categorySet'],
        skip: 0,
        take: 20,
        order: { sequence: 'ASC', name: 'ASC' },
      });
    });

    it('should calculate skip correctly for page 2', async () => {
      categoryRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(2, 10);

      expect(categoryRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        relations: ['categorySet'],
        skip: 10,
        take: 10,
        order: { sequence: 'ASC', name: 'ASC' },
      });
    });

    it('should use default page 1 and limit 20 when called without arguments', async () => {
      categoryRepository.findAndCount.mockResolvedValue([[], 0]);

      const result = await service.findAll();

      expect(categoryRepository.findAndCount).toHaveBeenCalledWith({
        where: { deletedAt: IsNull() },
        relations: ['categorySet'],
        skip: 0,
        take: 20,
        order: { sequence: 'ASC', name: 'ASC' },
      });
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
    });
  });

  describe('findById', () => {
    it('should return issue category by ID', async () => {
      const category = { id: 'cat-uuid', code: 'PERSONAL', name: 'Personal Issues' };
      categoryRepository.findOne.mockResolvedValue(category as any);

      const result = await service.findById('cat-uuid');

      expect(result).toEqual(category);
      expect(categoryRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'cat-uuid', deletedAt: IsNull() },
        relations: ['categorySet'],
      });
    });

    it('should throw NotFoundException if category not found', async () => {
      categoryRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('invalid-uuid')).rejects.toThrow(NotFoundException);
      await expect(service.findById('invalid-uuid')).rejects.toThrow(
        'Issue category invalid-uuid not found',
      );
    });
  });

  describe('create', () => {
    it('should create a new issue category', async () => {
      const dto = {
        name: 'Personal Issues',
        code: 'PERSONAL',
        type: 'personal',
        sequence: 0,
        isActive: true,
      };
      const actorId = 'actor-uuid';
      const createdCategory = { id: 'cat-uuid', ...dto, createdBy: actorId };

      categoryRepository.findOne.mockResolvedValue(null);
      categoryRepository.create.mockReturnValue(createdCategory as any);
      categoryRepository.save.mockResolvedValue(createdCategory as any);

      const result = await service.create(dto, actorId);

      expect(result).toEqual(createdCategory);
      expect(categoryRepository.findOne).toHaveBeenCalledWith({ where: { code: dto.code } });
      expect(categoryRepository.create).toHaveBeenCalledWith({ ...dto, createdBy: actorId });
      expect(categoryRepository.save).toHaveBeenCalledWith(createdCategory);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'problem_category',
        entityId: createdCategory.id,
        actorId,
        newValue: createdCategory,
      });
    });

    it('should throw ConflictException if code already exists', async () => {
      const dto = { name: 'Personal Issues', code: 'PERSONAL' };
      const actorId = 'actor-uuid';
      const existingCategory = { id: 'existing-uuid', code: 'PERSONAL' };

      categoryRepository.findOne.mockResolvedValue(existingCategory as any);

      await expect(service.create(dto, actorId)).rejects.toThrow(ConflictException);
      await expect(service.create(dto, actorId)).rejects.toThrow(
        'Issue category code "PERSONAL" already exists',
      );
      expect(categoryRepository.create).not.toHaveBeenCalled();
      expect(categoryRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should update an existing issue category', async () => {
      const id = 'cat-uuid';
      const dto = { name: 'Updated Personal Issues', sequence: 1 };
      const actorId = 'actor-uuid';
      const existingCategory = { id, code: 'PERSONAL', name: 'Personal Issues', sequence: 0 };
      const updatedCategory = { ...existingCategory, ...dto, updatedBy: actorId };

      categoryRepository.findOne.mockResolvedValue(existingCategory as any);
      categoryRepository.save.mockResolvedValue(updatedCategory as any);

      const result = await service.update(id, dto, actorId);

      expect(result).toEqual(updatedCategory);
      expect(categoryRepository.findOne).toHaveBeenCalledWith({
        where: { id, deletedAt: IsNull() },
        relations: ['categorySet'],
      });
      expect(categoryRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'problem_category',
          entityId: id,
          actorId,
          newValue: updatedCategory,
        }),
      );
    });

    it('should throw NotFoundException if category not found', async () => {
      const id = 'invalid-uuid';
      const dto = { name: 'Updated Name' };
      const actorId = 'actor-uuid';

      categoryRepository.findOne.mockResolvedValue(null);

      await expect(service.update(id, dto, actorId)).rejects.toThrow(NotFoundException);
      expect(categoryRepository.save).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });

    it('should throw ConflictException if updated code conflicts with an existing record', async () => {
      const id = 'cat-uuid';
      const existingCategory = { id, code: 'PERSONAL', name: 'Personal Issues' };
      const conflictCategory = { id: 'other-uuid', code: 'WORK' };
      const actorId = 'actor-uuid';

      // findOne is called twice: once for findById (with relations), once for conflict check
      categoryRepository.findOne
        .mockResolvedValueOnce(existingCategory as any)
        .mockResolvedValueOnce(conflictCategory as any);

      await expect(service.update(id, { code: 'WORK' }, actorId)).rejects.toThrow(
        ConflictException,
      );
      expect(categoryRepository.save).not.toHaveBeenCalled();
    });

    it('should skip conflict check when code is unchanged', async () => {
      const id = 'cat-uuid';
      const existingCategory = { id, code: 'PERSONAL', name: 'Personal Issues' };
      const updatedCategory = { ...existingCategory, name: 'New Name', updatedBy: 'actor-uuid' };
      const actorId = 'actor-uuid';

      categoryRepository.findOne.mockResolvedValueOnce(existingCategory as any);
      categoryRepository.save.mockResolvedValue(updatedCategory as any);

      const result = await service.update(id, { code: 'PERSONAL', name: 'New Name' }, actorId);

      // Only one findOne call (findById), no second conflict-check call
      expect(categoryRepository.findOne).toHaveBeenCalledTimes(1);
      expect(categoryRepository.save).toHaveBeenCalled();
      expect(result.name).toBe('New Name');
    });

    it('should skip conflict check when code is not in dto', async () => {
      const id = 'cat-uuid';
      const existingCategory = { id, code: 'PERSONAL', name: 'Personal Issues' };
      const updatedCategory = { ...existingCategory, name: 'New Name', updatedBy: 'actor-uuid' };
      const actorId = 'actor-uuid';

      categoryRepository.findOne.mockResolvedValueOnce(existingCategory as any);
      categoryRepository.save.mockResolvedValue(updatedCategory as any);

      await service.update(id, { name: 'New Name' }, actorId);

      // Only one findOne call (findById), no conflict check
      expect(categoryRepository.findOne).toHaveBeenCalledTimes(1);
      expect(categoryRepository.save).toHaveBeenCalled();
    });

    it('should throw BadRequestException when activating a top-level category with no active sub-issues', async () => {
      const id = 'cat-uuid';
      // parentCategoryId is undefined → top-level category
      const existingCategory = {
        id,
        code: 'PERSONAL',
        name: 'Personal Issues',
        isActive: false,
        parentCategoryId: null,
      };
      const actorId = 'actor-uuid';

      categoryRepository.findOne.mockResolvedValueOnce(existingCategory as any);
      // Sub-issues live in problem_categories (parentCategoryId), not problem_subcategories
      categoryRepository.count.mockResolvedValue(0);

      await expect(service.update(id, { isActive: true }, actorId)).rejects.toThrow(
        BadRequestException,
      );
      expect(categoryRepository.save).not.toHaveBeenCalled();
    });

    it('should allow activating a top-level category that has active sub-issues', async () => {
      const id = 'cat-uuid';
      const existingCategory = {
        id,
        code: 'PERSONAL',
        name: 'Personal Issues',
        isActive: false,
        parentCategoryId: null,
      };
      const updatedCategory = { ...existingCategory, isActive: true, updatedBy: 'actor-uuid' };
      const actorId = 'actor-uuid';

      categoryRepository.findOne.mockResolvedValueOnce(existingCategory as any);
      // Sub-issues live in problem_categories (parentCategoryId), not problem_subcategories
      categoryRepository.count.mockResolvedValue(3);
      categoryRepository.save.mockResolvedValue(updatedCategory as any);

      const result = await service.update(id, { isActive: true }, actorId);
      expect(result.isActive).toBe(true);
      expect(categoryRepository.save).toHaveBeenCalled();
    });

    it('should allow activating a sub-issue without checking for children', async () => {
      const id = 'sub-uuid';
      // parentCategoryId is set → this is a sub-issue, skip the sub-count guard
      const existingCategory = {
        id,
        code: 'ADD_ALCOHOL',
        name: 'Alcohol',
        isActive: false,
        parentCategoryId: 'parent-uuid',
      };
      const updatedCategory = { ...existingCategory, isActive: true, updatedBy: 'actor-uuid' };
      const actorId = 'actor-uuid';

      categoryRepository.findOne.mockResolvedValueOnce(existingCategory as any);
      categoryRepository.save.mockResolvedValue(updatedCategory as any);

      const result = await service.update(id, { isActive: true }, actorId);
      expect(result.isActive).toBe(true);
      // count should NOT be called for sub-issues
      expect(categoryRepository.count).not.toHaveBeenCalled();
    });
  });

  describe('softDelete', () => {
    it('should soft delete a issue category', async () => {
      const id = 'cat-uuid';
      const actorId = 'actor-uuid';
      const category = { id, code: 'PERSONAL', name: 'Personal Issues' };

      categoryRepository.findOne.mockResolvedValue(category as any);
      categoryRepository.softDelete.mockResolvedValue({ affected: 1 } as any);

      await service.softDelete(id, actorId);

      expect(categoryRepository.findOne).toHaveBeenCalledWith({
        where: { id, deletedAt: IsNull() },
        relations: ['categorySet'],
      });
      expect(categoryRepository.softDelete).toHaveBeenCalledWith(id);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'problem_category',
        entityId: id,
        actorId,
        oldValue: category,
      });
    });

    it('should throw NotFoundException if category not found', async () => {
      const id = 'invalid-uuid';
      const actorId = 'actor-uuid';

      categoryRepository.findOne.mockResolvedValue(null);

      await expect(service.softDelete(id, actorId)).rejects.toThrow(NotFoundException);
      expect(categoryRepository.softDelete).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });
  });

  describe('getSubcategories', () => {
    it('should return subcategories for a valid category', async () => {
      const categoryId = 'cat-uuid';
      const category = { id: categoryId, code: 'PERSONAL', name: 'Personal Issues' };
      const subcategories = [
        { id: 'sub-1', categoryId, code: 'ANXIETY', name: 'Anxiety' },
        { id: 'sub-2', categoryId, code: 'DEPRESSION', name: 'Depression' },
      ];

      categoryRepository.findOne.mockResolvedValue(category as any);
      subcategoryRepository.find.mockResolvedValue(subcategories as any);

      const result = await service.getSubcategories(categoryId);

      expect(result).toEqual(subcategories);
      expect(categoryRepository.findOne).toHaveBeenCalledWith({
        where: { id: categoryId, deletedAt: IsNull() },
        relations: ['categorySet'],
      });
      expect(subcategoryRepository.find).toHaveBeenCalledWith({
        where: { categoryId, deletedAt: IsNull() },
        order: { name: 'ASC' },
      });
    });

    it('should throw NotFoundException if category does not exist', async () => {
      categoryRepository.findOne.mockResolvedValue(null);

      await expect(service.getSubcategories('invalid-uuid')).rejects.toThrow(NotFoundException);
      expect(subcategoryRepository.find).not.toHaveBeenCalled();
    });
  });

  describe('createSubcategory', () => {
    it('should create a subcategory under a valid category', async () => {
      const categoryId = 'cat-uuid';
      const dto = { name: 'Anxiety', code: 'ANXIETY', isActive: true };
      const actorId = 'actor-uuid';
      const category = { id: categoryId, code: 'PERSONAL', name: 'Personal Issues' };
      const createdSubcategory = { id: 'sub-uuid', categoryId, ...dto, createdBy: actorId };

      categoryRepository.findOne.mockResolvedValue(category as any);
      subcategoryRepository.findOne.mockResolvedValue(null);
      subcategoryRepository.create.mockReturnValue(createdSubcategory as any);
      subcategoryRepository.save.mockResolvedValue(createdSubcategory as any);

      const result = await service.createSubcategory(categoryId, dto, actorId);

      expect(result).toEqual(createdSubcategory);
      expect(subcategoryRepository.findOne).toHaveBeenCalledWith({ where: { code: dto.code } });
      expect(subcategoryRepository.create).toHaveBeenCalledWith({
        ...dto,
        categoryId,
        createdBy: actorId,
      });
      expect(subcategoryRepository.save).toHaveBeenCalledWith(createdSubcategory);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'problem_subcategory',
        entityId: createdSubcategory.id,
        actorId,
        newValue: createdSubcategory,
      });
    });

    it('should throw NotFoundException if category does not exist', async () => {
      categoryRepository.findOne.mockResolvedValue(null);
      const dto = { name: 'Anxiety', code: 'ANXIETY' };

      await expect(service.createSubcategory('invalid-uuid', dto, 'actor-uuid')).rejects.toThrow(
        NotFoundException,
      );
      expect(subcategoryRepository.create).not.toHaveBeenCalled();
      expect(subcategoryRepository.save).not.toHaveBeenCalled();
    });

    it('should throw ConflictException if subcategory code already exists', async () => {
      const category = { id: 'cat-uuid', code: 'PERSONAL', name: 'Personal Issues' };
      const dto = { name: 'Anxiety', code: 'ANXIETY' };
      const existingSub = { id: 'existing-uuid', code: 'ANXIETY' };

      categoryRepository.findOne.mockResolvedValue(category as any);
      subcategoryRepository.findOne.mockResolvedValue(existingSub as any);

      await expect(service.createSubcategory('cat-uuid', dto, 'actor-uuid')).rejects.toThrow(
        ConflictException,
      );
      await expect(service.createSubcategory('cat-uuid', dto, 'actor-uuid')).rejects.toThrow(
        'Problem subcategory code "ANXIETY" already exists',
      );
      expect(subcategoryRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('updateSubcategory', () => {
    it('should update a subcategory', async () => {
      const subId = 'sub-uuid';
      const dto = { name: 'Severe Anxiety' };
      const actorId = 'actor-uuid';
      const existingSub = { id: subId, categoryId: 'cat-uuid', code: 'ANXIETY', name: 'Anxiety' };
      const updatedSub = { ...existingSub, ...dto, updatedBy: actorId };

      subcategoryRepository.findOne.mockResolvedValue(existingSub as any);
      subcategoryRepository.save.mockResolvedValue(updatedSub as any);

      const result = await service.updateSubcategory(subId, dto, actorId);

      expect(result).toEqual(updatedSub);
      expect(subcategoryRepository.findOne).toHaveBeenCalledWith({
        where: { id: subId, deletedAt: IsNull() },
      });
      expect(subcategoryRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'problem_subcategory',
          entityId: subId,
          actorId,
          newValue: updatedSub,
        }),
      );
    });

    it('should throw NotFoundException if subcategory not found', async () => {
      subcategoryRepository.findOne.mockResolvedValue(null);

      await expect(
        service.updateSubcategory('invalid-uuid', { name: 'Updated' }, 'actor-uuid'),
      ).rejects.toThrow(NotFoundException);
      expect(subcategoryRepository.save).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });

    it('should throw ConflictException if updated code conflicts with an existing subcategory', async () => {
      const subId = 'sub-uuid';
      const existingSub = { id: subId, categoryId: 'cat-uuid', code: 'ANXIETY', name: 'Anxiety' };
      const conflictSub = { id: 'other-uuid', code: 'DEPRESSION' };
      const actorId = 'actor-uuid';

      subcategoryRepository.findOne
        .mockResolvedValueOnce(existingSub as any) // findSubcategory
        .mockResolvedValueOnce(conflictSub as any); // conflict check

      await expect(
        service.updateSubcategory(subId, { code: 'DEPRESSION' }, actorId),
      ).rejects.toThrow(ConflictException);
      expect(subcategoryRepository.save).not.toHaveBeenCalled();
    });

    it('should skip conflict check when code is unchanged', async () => {
      const subId = 'sub-uuid';
      const existingSub = { id: subId, categoryId: 'cat-uuid', code: 'ANXIETY', name: 'Anxiety' };
      const updatedSub = { ...existingSub, name: 'Updated Anxiety', updatedBy: 'actor-uuid' };
      const actorId = 'actor-uuid';

      subcategoryRepository.findOne.mockResolvedValueOnce(existingSub as any);
      subcategoryRepository.save.mockResolvedValue(updatedSub as any);

      await service.updateSubcategory(subId, { code: 'ANXIETY', name: 'Updated Anxiety' }, actorId);

      // Only one findOne (findSubcategory), no second conflict-check call
      expect(subcategoryRepository.findOne).toHaveBeenCalledTimes(1);
      expect(subcategoryRepository.save).toHaveBeenCalled();
    });

    it('should skip conflict check when code is not in dto', async () => {
      const subId = 'sub-uuid';
      const existingSub = { id: subId, categoryId: 'cat-uuid', code: 'ANXIETY', name: 'Anxiety' };
      const updatedSub = { ...existingSub, name: 'Updated Anxiety', updatedBy: 'actor-uuid' };
      const actorId = 'actor-uuid';

      subcategoryRepository.findOne.mockResolvedValueOnce(existingSub as any);
      subcategoryRepository.save.mockResolvedValue(updatedSub as any);

      await service.updateSubcategory(subId, { name: 'Updated Anxiety' }, actorId);

      // Only one findOne call (findSubcategory), no conflict check
      expect(subcategoryRepository.findOne).toHaveBeenCalledTimes(1);
      expect(subcategoryRepository.save).toHaveBeenCalled();
    });
  });

  describe('deleteSubcategory', () => {
    it('should soft delete a subcategory', async () => {
      const subId = 'sub-uuid';
      const actorId = 'actor-uuid';
      const subcategory = { id: subId, categoryId: 'cat-uuid', code: 'ANXIETY', name: 'Anxiety' };

      subcategoryRepository.findOne.mockResolvedValue(subcategory as any);
      subcategoryRepository.softDelete.mockResolvedValue({ affected: 1 } as any);

      await service.deleteSubcategory(subId, actorId);

      expect(subcategoryRepository.findOne).toHaveBeenCalledWith({
        where: { id: subId, deletedAt: IsNull() },
      });
      expect(subcategoryRepository.softDelete).toHaveBeenCalledWith(subId);
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'problem_subcategory',
        entityId: subId,
        actorId,
        oldValue: subcategory,
      });
    });

    it('should throw NotFoundException if subcategory not found', async () => {
      subcategoryRepository.findOne.mockResolvedValue(null);

      await expect(service.deleteSubcategory('invalid-uuid', 'actor-uuid')).rejects.toThrow(
        NotFoundException,
      );
      expect(subcategoryRepository.softDelete).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });
  });
});
