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
   * Responses are cached in memory per (category[, accountId]) key.
   *
   * @param category  - The category key to filter by
   * @param accountId - Optional account UUID.  When supplied, returns the union of
   *                    account-scoped items AND global (accountId IS NULL) items so
   *                    that per-account dropdowns show both custom + platform values.
   *                    When omitted, returns ALL active items for the category
   *                    regardless of accountId (used by the admin management UI).
   */
  async findByCategory(
    category: string,
    accountId?: string,
    includeInactive = false,
  ): Promise<ReferenceItem[]> {
    const cacheKey = `${category}:${accountId ?? ''}:${includeInactive}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    let items: ReferenceItem[];

    if (accountId) {
      // Return account-scoped + global items merged via OR predicate
      const qb = this.referenceItemRepository
        .createQueryBuilder('ri')
        .where('ri.category = :category', { category })
        .andWhere('ri.deletedAt IS NULL')
        .andWhere('(ri.accountId = :accountId OR ri.accountId IS NULL)', { accountId });

      if (!includeInactive) {
        qb.andWhere('ri.isActive = true');
      }

      items = await qb.orderBy('ri.sortOrder', 'ASC').addOrderBy('ri.label', 'ASC').getMany();
    } else {
      // Backward-compatible path: all items for the category
      const where: Record<string, unknown> = { category, deletedAt: IsNull() };
      if (!includeInactive) {
        where.isActive = true;
      }
      items = await this.referenceItemRepository.find({
        where,
        order: { sortOrder: 'ASC', label: 'ASC' },
      });
    }

    this.cache.set(cacheKey, items);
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
    // Check uniqueness scoped by accountId (mirrors the two partial indexes in the DB).
    // Split into two branches to keep TypeORM types strict (no `as any` cast).
    const existing = dto.accountId
      ? await this.referenceItemRepository.findOne({
          where: {
            category: dto.category,
            value: dto.value,
            accountId: dto.accountId,
            deletedAt: IsNull(),
          },
        })
      : await this.referenceItemRepository.findOne({
          where: {
            category: dto.category,
            value: dto.value,
            accountId: IsNull(),
            deletedAt: IsNull(),
          },
        });
    if (existing) {
      throw new ConflictException(
        `Reference item with category "${dto.category}" and value "${dto.value}" already exists` +
          (dto.accountId ? ` for account ${dto.accountId}` : ' (global)'),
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
