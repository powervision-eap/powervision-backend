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

// ── Category-aware usage checks ───────────────────────────────────────────────

interface CategoryUsageCheck {
  /** Exact category key or RegExp that matches item.category */
  category: string | RegExp;
  /** Returns a parameterized SQL EXISTS query and its positional params */
  buildSql: (item: ReferenceItem) => { sql: string; params: unknown[] };
}

/**
 * Maps each known reference-data category to the table/column(s) that store
 * references to it.  Used by `ReferenceDataService.checkIsInUse()` to prevent
 * deletion of items that are still actively referenced.
 *
 * Category → table/column mapping:
 *   license_type              → providers.license_type_value       (varchar)
 *   provider_type             → providers.provider_type_value      (varchar)
 *   specialization            → providers.specializations          (jsonb array)
 *   session_mode              → providers.session_modes            (jsonb array)
 *   service_type              → providers.service_types            (jsonb array)
 *   employee_department       → employees.department               (varchar)
 *   employee_division         → employees.division                 (varchar)
 *   employee_office_location  → employees.office_location          (varchar)
 *   employee_business_unit    → employees.business_unit            (varchar)
 *   employee_* (dynamic)      → employees.custom_fields            (jsonb object,
 *                               key = category with 'employee_' prefix stripped)
 *
 * NOTE: specific employee_* entries MUST precede the dynamic RegExp fallback so
 * that Array.find() matches the more-specific rule first.
 */
const CATEGORY_USAGE_CHECKS: CategoryUsageCheck[] = [
  // ── Provider varchar columns ──────────────────────────────────────────────
  {
    category: 'license_type',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM providers WHERE license_type_value = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  {
    category: 'provider_type',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM providers WHERE provider_type_value = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  // ── Provider JSONB array columns ──────────────────────────────────────────
  {
    category: 'specialization',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM providers WHERE specializations @> $1::jsonb AND deleted_at IS NULL)',
      params: [JSON.stringify([item.value])],
    }),
  },
  {
    category: 'language',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM providers WHERE languages @> $1::jsonb AND deleted_at IS NULL)',
      params: [JSON.stringify([item.value])],
    }),
  },
  {
    category: 'dialect',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM providers WHERE dialects @> $1::jsonb AND deleted_at IS NULL)',
      params: [JSON.stringify([item.value])],
    }),
  },
  {
    category: 'session_mode',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM providers WHERE session_modes @> $1::jsonb AND deleted_at IS NULL)',
      params: [JSON.stringify([item.value])],
    }),
  },
  {
    category: 'service_type',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM providers WHERE service_types @> $1::jsonb AND deleted_at IS NULL)',
      params: [JSON.stringify([item.value])],
    }),
  },
  // ── Account varchar columns ───────────────────────────────────────────────
  {
    category: 'account_type',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM accounts WHERE account_type = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  // ── Additional account varchar columns ───────────────────────────────────
  {
    category: 'infomercials_format',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM accounts WHERE infomercials_format = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  // ── Account POC varchar column ────────────────────────────────────────────
  // poc_type reference values are stored in account_pocs.designation
  {
    category: 'poc_type',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM account_pocs WHERE designation = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  // ── Contract program_type (eap_plan_type options) ────────────────────────
  {
    category: 'eap_plan_type',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM contracts WHERE program_type = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  // ── Service code category ─────────────────────────────────────────────────
  {
    category: 'service_code_category',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM service_codes WHERE category = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  // ── Contract nested JSONB (modalities[] inside service_type_allocations[]) ─
  {
    category: 'modality',
    buildSql: (item) => ({
      // service_type_allocations is a JSONB array of objects, each of which may
      // contain a "modalities" string array.  We unnest the outer array and check
      // whether any element's "modalities" key contains the target value.
      sql: `SELECT EXISTS (
        SELECT 1 FROM contracts, jsonb_array_elements(service_type_allocations) AS alloc
        WHERE deleted_at IS NULL
          AND service_type_allocations IS NOT NULL
          AND (alloc -> 'modalities') @> $1::jsonb
      )`,
      params: [JSON.stringify([item.value])],
    }),
  },
  // ── Employee mapped columns (must precede dynamic employee_* catch-all) ───
  // Category names match the reference_items.category seeded in migration
  // 1776700000000-SeedEmployeeFieldCategories. mappedColumn values come from
  // 1777000000000-CreateCustomFieldDefinitions.
  {
    category: 'employee_department',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM employees WHERE department = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  {
    category: 'employee_division',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM employees WHERE division = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  {
    // fieldKey: 'work_location', mappedColumn: 'office_location'
    category: 'employee_work_location',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM employees WHERE office_location = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  {
    category: 'employee_business_unit',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM employees WHERE business_unit = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  {
    // fieldKey: 'entity', mappedColumn: 'entity'
    category: 'employee_entity',
    buildSql: (item) => ({
      sql: 'SELECT EXISTS (SELECT 1 FROM employees WHERE entity = $1 AND deleted_at IS NULL)',
      params: [item.value],
    }),
  },
  // ── Dynamic employee custom_fields catch-all (remaining employee_* categories) ──
  {
    category: /^employee_/,
    buildSql: (item) => {
      const fieldKey = item.category.replace('employee_', '');
      return {
        sql: 'SELECT EXISTS (SELECT 1 FROM employees WHERE custom_fields @> $1::jsonb AND deleted_at IS NULL)',
        params: [JSON.stringify({ [fieldKey]: item.value })],
      };
    },
  },
];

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

    await this.checkIsInUse(item);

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

  /**
   * Throws `ConflictException` if `item` is currently referenced by any active
   * provider or employee record.
   *
   * Looks up the appropriate EXISTS query from `CATEGORY_USAGE_CHECKS`.
   * Categories with no entry in the map are silently allowed (nothing references them).
   */
  private async checkIsInUse(item: ReferenceItem): Promise<void> {
    const check = CATEGORY_USAGE_CHECKS.find((c) =>
      typeof c.category === 'string'
        ? c.category === item.category
        : c.category.test(item.category),
    );

    if (!check) return;

    const { sql, params } = check.buildSql(item);

    const rows: Array<{ exists: boolean }> = await this.dataSource.query(sql, params);

    if (rows.length > 0 && rows[0]?.exists) {
      throw new ConflictException('This item is in use and cannot be deleted');
    }
  }

  private bustCache(): void {
    this.cache.clear();
  }
}
