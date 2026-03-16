import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { ReferenceItem } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { PaginatedResponseDto } from '@/common/dto';
import { CreateReferenceItemDto, UpdateReferenceItemDto, ReorderItemDto } from './dto';

@Injectable()
export class ReferenceDataService {
  /**
   * Simple in-memory cache keyed by category.
   * Populated on first `findByCategory()` call per category.
   * Cleared on any write operation (create / update / delete / reorder).
   *
   * NOTE: lives in a single Node.js process — does NOT propagate across pods
   * if the backend is horizontally scaled.  Acceptable for the current single-node
   * dev AKS setup; migrate to Redis cache in a follow-up ticket.
   */
  private readonly cache = new Map<string, ReferenceItem[]>();

  constructor(
    @InjectRepository(ReferenceItem)
    private readonly referenceItemRepository: Repository<ReferenceItem>,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------------- read

  /**
   * Returns active items for a given category, sorted by sort_order ASC, label ASC.
   * Safe for any authenticated user — used by form dropdowns.
   * Responses are cached in memory per category.
   */
  async findByCategory(category: string): Promise<ReferenceItem[]> {
    const cached = this.cache.get(category);
    if (cached) return cached;

    const items = await this.referenceItemRepository.find({
      where: { category, isActive: true, deletedAt: IsNull() },
      order: { sortOrder: 'ASC', label: 'ASC' },
    });

    this.cache.set(category, items);
    return items;
  }

  /**
   * Paginated list of ALL items (including inactive) — for admin management UI.
   */
  async findAll(page = 1, limit = 20): Promise<PaginatedResponseDto<ReferenceItem>> {
    const skip = (page - 1) * limit;
    const [data, total] = await this.referenceItemRepository.findAndCount({
      where: { deletedAt: IsNull() },
      skip,
      take: limit,
      order: { category: 'ASC', sortOrder: 'ASC' },
    });
    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findById(id: string): Promise<ReferenceItem> {
    const item = await this.referenceItemRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!item) {
      throw new NotFoundException(`Reference item ${id} not found`);
    }
    return item;
  }

  // ---------------------------------------------------------------------- write

  async create(dto: CreateReferenceItemDto, actorId: string): Promise<ReferenceItem> {
    const existing = await this.referenceItemRepository.findOne({
      where: { category: dto.category, value: dto.value },
    });
    if (existing) {
      throw new ConflictException(
        `Reference item with category "${dto.category}" and value "${dto.value}" already exists`,
      );
    }

    const item = this.referenceItemRepository.create({
      ...dto,
      isActive: dto.isActive ?? true,
      isSystem: dto.isSystem ?? false,
      sortOrder: dto.sortOrder ?? 0,
      createdBy: actorId,
    });
    const saved = await this.referenceItemRepository.save(item);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'reference_item',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    this.bustCache();
    return saved;
  }

  async update(id: string, dto: UpdateReferenceItemDto, actorId: string): Promise<ReferenceItem> {
    const item = await this.findById(id);

    // Defence-in-depth: rejects callers that bypass the HTTP pipeline
    // (unit tests, seed scripts) and pass isSystem directly to the service.
    // HTTP requests are rejected earlier by ValidationPipe (forbidNonWhitelisted: true).
    if ('isSystem' in (dto as Record<string, unknown>)) {
      throw new BadRequestException('isSystem cannot be changed after creation');
    }

    const oldValue = { ...item };

    Object.assign(item, dto, { updatedBy: actorId });
    const updated = await this.referenceItemRepository.save(item);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'reference_item',
      entityId: id,
      actorId,
      oldValue,
      newValue: updated,
    });

    this.bustCache();
    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const item = await this.findById(id);

    if (item.isSystem) {
      throw new BadRequestException('System reference items cannot be deleted');
    }

    await this.referenceItemRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'reference_item',
      entityId: id,
      actorId,
      oldValue: item,
    });

    this.bustCache();
  }

  /**
   * Bulk sort-order update — wrapped in a transaction for atomicity.
   */
  async reorder(items: ReorderItemDto[], actorId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      for (const { id, sortOrder } of items) {
        await manager.update(ReferenceItem, id, {
          sortOrder,
          updatedBy: actorId,
        });
      }
    });

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'reference_item',
      entityId: 'bulk-reorder',
      actorId,
      newValue: { action: 'reorder', itemCount: items.length, ids: items.map((i) => i.id) },
    });

    this.bustCache();
  }

  // ------------------------------------------------------------------ private

  private bustCache(): void {
    this.cache.clear();
  }
}
