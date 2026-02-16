import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { CategorySet } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { CreateCategorySetDto, UpdateCategorySetDto } from './dto';

@Injectable()
export class CategorySetsService {
  constructor(
    @InjectRepository(CategorySet)
    private readonly categorySetRepository: Repository<CategorySet>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(): Promise<CategorySet[]> {
    return this.categorySetRepository.find({
      where: { deletedAt: IsNull() },
      order: { name: 'ASC' },
    });
  }

  async findById(id: string): Promise<CategorySet> {
    const set = await this.categorySetRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!set) {
      throw new NotFoundException(`Category set ${id} not found`);
    }
    return set;
  }

  async create(dto: CreateCategorySetDto, actorId: string): Promise<CategorySet> {
    const existing = await this.categorySetRepository.findOne({ where: { code: dto.code } });
    if (existing) {
      throw new ConflictException(`Category set code "${dto.code}" already exists`);
    }

    const set = this.categorySetRepository.create({ ...dto, createdBy: actorId });
    const saved = await this.categorySetRepository.save(set);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'category_set',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async update(id: string, dto: UpdateCategorySetDto, actorId: string): Promise<CategorySet> {
    const set = await this.findById(id);
    Object.assign(set, dto, { updatedBy: actorId });
    const updated = await this.categorySetRepository.save(set);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'category_set',
      entityId: id,
      actorId,
      newValue: updated,
    });

    return updated;
  }

  async remove(id: string, actorId: string): Promise<void> {
    const set = await this.findById(id);
    await this.categorySetRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'category_set',
      entityId: id,
      actorId,
      oldValue: set,
    });
  }
}
