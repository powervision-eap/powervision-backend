import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { SourceTrigger, SourceTriggerSubcategory } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import {
  CreateSourceTriggerDto,
  UpdateSourceTriggerDto,
  CreateSourceTriggerSubcategoryDto,
  UpdateSourceTriggerSubcategoryDto,
} from './dto';
import { PaginatedResponseDto } from '@/common/dto';

@Injectable()
export class SourceTriggersService {
  constructor(
    @InjectRepository(SourceTrigger)
    private readonly sourceTriggerRepository: Repository<SourceTrigger>,
    @InjectRepository(SourceTriggerSubcategory)
    private readonly sourceTriggerSubcategoryRepository: Repository<SourceTriggerSubcategory>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(page = 1, limit = 20): Promise<PaginatedResponseDto<SourceTrigger>> {
    const skip = (page - 1) * limit;
    const [data, total] = await this.sourceTriggerRepository.findAndCount({
      where: { deletedAt: IsNull() },
      skip,
      take: limit,
      order: { sequence: 'ASC', name: 'ASC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findById(id: string): Promise<SourceTrigger> {
    const trigger = await this.sourceTriggerRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!trigger) {
      throw new NotFoundException(`Source/trigger category ${id} not found`);
    }
    return trigger;
  }

  async create(dto: CreateSourceTriggerDto, actorId: string): Promise<SourceTrigger> {
    const existing = await this.sourceTriggerRepository.findOne({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException(`Source/trigger code "${dto.code}" already exists`);
    }

    const trigger = this.sourceTriggerRepository.create({ ...dto, createdBy: actorId });
    const saved = await this.sourceTriggerRepository.save(trigger);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'source_trigger',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async update(id: string, dto: UpdateSourceTriggerDto, actorId: string): Promise<SourceTrigger> {
    const trigger = await this.findById(id);

    // G4-B: Cannot activate a top-level trigger that has no active sub-options.
    // Sub-options are stored in the same source_triggers table using parentTriggerId.
    if (dto.isActive === true && !trigger.isActive && !trigger.parentTriggerId) {
      const activeSubCount = await this.sourceTriggerRepository.count({
        where: { parentTriggerId: id, isActive: true, deletedAt: IsNull() },
      });
      if (activeSubCount === 0) {
        throw new BadRequestException(
          'Cannot activate a source/trigger category without at least one active sub-option',
        );
      }
    }

    if (dto.code && dto.code !== trigger.code) {
      const conflict = await this.sourceTriggerRepository.findOne({
        where: { code: dto.code },
      });
      if (conflict) {
        throw new ConflictException(`Source/trigger code "${dto.code}" already exists`);
      }
    }

    const oldValue = { ...trigger };

    Object.assign(trigger, dto, { updatedBy: actorId });
    const updated = await this.sourceTriggerRepository.save(trigger);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'source_trigger',
      entityId: id,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const trigger = await this.findById(id);
    await this.sourceTriggerRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'source_trigger',
      entityId: id,
      actorId,
      oldValue: trigger,
    });
  }

  async getSubcategories(triggerId: string): Promise<SourceTriggerSubcategory[]> {
    await this.findById(triggerId);
    return this.sourceTriggerSubcategoryRepository.find({
      where: { triggerId, deletedAt: IsNull() },
      order: { name: 'ASC' },
    });
  }

  async createSubcategory(
    triggerId: string,
    dto: CreateSourceTriggerSubcategoryDto,
    actorId: string,
  ): Promise<SourceTriggerSubcategory> {
    await this.findById(triggerId);

    const existing = await this.sourceTriggerSubcategoryRepository.findOne({
      where: { code: dto.code },
    });
    if (existing) {
      throw new ConflictException(`Source/trigger subcategory code "${dto.code}" already exists`);
    }

    const subcategory = this.sourceTriggerSubcategoryRepository.create({
      ...dto,
      triggerId,
      createdBy: actorId,
    });
    const saved = await this.sourceTriggerSubcategoryRepository.save(subcategory);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'source_trigger_subcategory',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async updateSubcategory(
    subId: string,
    dto: UpdateSourceTriggerSubcategoryDto,
    actorId: string,
  ): Promise<SourceTriggerSubcategory> {
    const subcategory = await this.findSubcategory(subId);

    if (dto.code && dto.code !== subcategory.code) {
      const conflict = await this.sourceTriggerSubcategoryRepository.findOne({
        where: { code: dto.code },
      });
      if (conflict) {
        throw new ConflictException(`Source/trigger subcategory code "${dto.code}" already exists`);
      }
    }

    const oldValue = { ...subcategory };

    Object.assign(subcategory, dto, { updatedBy: actorId });
    const updated = await this.sourceTriggerSubcategoryRepository.save(subcategory);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'source_trigger_subcategory',
      entityId: subId,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async deleteSubcategory(subId: string, actorId: string): Promise<void> {
    const subcategory = await this.findSubcategory(subId);
    await this.sourceTriggerSubcategoryRepository.softDelete(subId);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'source_trigger_subcategory',
      entityId: subId,
      actorId,
      oldValue: subcategory,
    });
  }

  private async findSubcategory(id: string): Promise<SourceTriggerSubcategory> {
    const subcategory = await this.sourceTriggerSubcategoryRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!subcategory) {
      throw new NotFoundException(`Source/trigger subcategory ${id} not found`);
    }
    return subcategory;
  }
}
