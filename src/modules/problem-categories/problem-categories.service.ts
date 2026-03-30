import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { ProblemCategory, ProblemSubcategory } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import {
  CreateProblemCategoryDto,
  UpdateProblemCategoryDto,
  CreateProblemSubcategoryDto,
  UpdateProblemSubcategoryDto,
} from './dto';
import { PaginatedResponseDto } from '@/common/dto';

@Injectable()
export class ProblemCategoriesService {
  constructor(
    @InjectRepository(ProblemCategory)
    private readonly problemCategoryRepository: Repository<ProblemCategory>,
    @InjectRepository(ProblemSubcategory)
    private readonly problemSubcategoryRepository: Repository<ProblemSubcategory>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(page = 1, limit = 20): Promise<PaginatedResponseDto<ProblemCategory>> {
    const skip = (page - 1) * limit;
    const [data, total] = await this.problemCategoryRepository.findAndCount({
      where: { deletedAt: IsNull() },
      relations: ['categorySet'],
      skip,
      take: limit,
      order: { sequence: 'ASC', name: 'ASC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findById(id: string): Promise<ProblemCategory> {
    const category = await this.problemCategoryRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['categorySet'],
    });
    if (!category) {
      throw new NotFoundException(`Issue category ${id} not found`);
    }
    return category;
  }

  async create(dto: CreateProblemCategoryDto, actorId: string): Promise<ProblemCategory> {
    const existing = await this.problemCategoryRepository.findOne({ where: { code: dto.code } });
    if (existing) {
      throw new ConflictException(`Issue category code "${dto.code}" already exists`);
    }

    const category = this.problemCategoryRepository.create({ ...dto, createdBy: actorId });
    const saved = await this.problemCategoryRepository.save(category);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'problem_category',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async update(
    id: string,
    dto: UpdateProblemCategoryDto,
    actorId: string,
  ): Promise<ProblemCategory> {
    const category = await this.findById(id);

    // G4-B: Cannot activate a top-level category that has no active sub-issues.
    // Sub-issues are stored in the same problem_categories table using parentCategoryId.
    if (dto.isActive === true && !category.isActive && !category.parentCategoryId) {
      const activeSubCount = await this.problemCategoryRepository.count({
        where: { parentCategoryId: id, isActive: true, deletedAt: IsNull() },
      });
      if (activeSubCount === 0) {
        throw new BadRequestException(
          'Cannot activate a presenting issue category without at least one active sub-issue',
        );
      }
    }

    if (dto.code && dto.code !== category.code) {
      const conflict = await this.problemCategoryRepository.findOne({
        where: { code: dto.code },
      });
      if (conflict) {
        throw new ConflictException(`Issue category code "${dto.code}" already exists`);
      }
    }

    const oldValue = { ...category };

    Object.assign(category, dto, { updatedBy: actorId });
    const updated = await this.problemCategoryRepository.save(category);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'problem_category',
      entityId: id,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const category = await this.findById(id);
    await this.problemCategoryRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'problem_category',
      entityId: id,
      actorId,
      oldValue: category,
    });
  }

  async getSubcategories(categoryId: string): Promise<ProblemSubcategory[]> {
    await this.findById(categoryId);
    return this.problemSubcategoryRepository.find({
      where: { categoryId, deletedAt: IsNull() },
      order: { name: 'ASC' },
    });
  }

  async createSubcategory(
    categoryId: string,
    dto: CreateProblemSubcategoryDto,
    actorId: string,
  ): Promise<ProblemSubcategory> {
    await this.findById(categoryId);

    const existing = await this.problemSubcategoryRepository.findOne({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException(`Problem subcategory code "${dto.code}" already exists`);
    }

    const subcategory = this.problemSubcategoryRepository.create({
      ...dto,
      categoryId,
      createdBy: actorId,
    });
    const saved = await this.problemSubcategoryRepository.save(subcategory);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'problem_subcategory',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async updateSubcategory(
    subId: string,
    dto: UpdateProblemSubcategoryDto,
    actorId: string,
  ): Promise<ProblemSubcategory> {
    const subcategory = await this.findSubcategory(subId);

    if (dto.code && dto.code !== subcategory.code) {
      const conflict = await this.problemSubcategoryRepository.findOne({
        where: { code: dto.code },
      });
      if (conflict) {
        throw new ConflictException(`Problem subcategory code "${dto.code}" already exists`);
      }
    }

    const oldValue = { ...subcategory };

    Object.assign(subcategory, dto, { updatedBy: actorId });
    const updated = await this.problemSubcategoryRepository.save(subcategory);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'problem_subcategory',
      entityId: subId,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async deleteSubcategory(subId: string, actorId: string): Promise<void> {
    const subcategory = await this.findSubcategory(subId);
    await this.problemSubcategoryRepository.softDelete(subId);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'problem_subcategory',
      entityId: subId,
      actorId,
      oldValue: subcategory,
    });
  }

  private async findSubcategory(id: string): Promise<ProblemSubcategory> {
    const subcategory = await this.problemSubcategoryRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!subcategory) {
      throw new NotFoundException(`Problem subcategory ${id} not found`);
    }
    return subcategory;
  }
}
