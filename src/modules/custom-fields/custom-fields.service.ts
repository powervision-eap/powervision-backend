import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { CustomFieldDefinition } from '@/database/entities/custom-field-definition.entity';
import { AuditService } from '../audit/audit.service';
import { CreateCustomFieldDto, UpdateCustomFieldDto } from './dto';

export interface FieldUsageCounts {
  /** fieldKey → number of employees using this field */
  fields: Record<string, number>;
  /** "category::value" → number of employees using this option */
  options: Record<string, number>;
}

/**
 * Allowlist of employee table columns that may appear as mappedColumn.
 * Shared by getUsageCounts() and checkIsInUse() to prevent SQL injection
 * via interpolated column identifiers.
 */
const ALLOWED_MAPPED_COLUMNS = new Set([
  'department',
  'division',
  'office_location',
  'business_unit',
  'entity',
]);

@Injectable()
export class CustomFieldsService {
  constructor(
    @InjectRepository(CustomFieldDefinition)
    private readonly repo: Repository<CustomFieldDefinition>,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Returns field definitions for a given account + formTarget.
   * Merges global (accountId IS NULL) definitions with account-specific ones.
   * Optionally includes inactive fields (for the management UI).
   */
  async findByAccountAndTarget(
    accountId: string,
    formTarget: string,
    includeInactive = false,
  ): Promise<CustomFieldDefinition[]> {
    const qb = this.repo
      .createQueryBuilder('cfd')
      .where('cfd.formTarget = :formTarget', { formTarget })
      .andWhere('cfd.deletedAt IS NULL')
      .andWhere('(cfd.accountId = :accountId OR cfd.accountId IS NULL)', { accountId });

    if (!includeInactive) {
      qb.andWhere('cfd.isActive = true');
    }

    return qb.orderBy('cfd.sortOrder', 'ASC').addOrderBy('cfd.label', 'ASC').getMany();
  }

  async findById(id: string): Promise<CustomFieldDefinition> {
    const item = await this.repo.findOne({ where: { id, deletedAt: IsNull() } });
    if (!item) throw new NotFoundException(`Custom field definition ${id} not found`);
    return item;
  }

  async create(dto: CreateCustomFieldDto, actorId: string): Promise<CustomFieldDefinition> {
    // Auto-generate fieldKey from label
    const fieldKey = dto.label
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^\w_]/g, '');

    // Check uniqueness within account + formTarget
    const existing = await this.repo.findOne({
      where: {
        formTarget: dto.formTarget,
        fieldKey,
        accountId: dto.accountId,
        deletedAt: IsNull(),
      },
    });
    if (existing) {
      throw new ConflictException(`A field with key "${fieldKey}" already exists for this account`);
    }

    const item = this.repo.create({
      accountId: dto.accountId,
      formTarget: dto.formTarget,
      label: dto.label,
      fieldType: dto.fieldType as 'text' | 'select',
      fieldKey,
      isActive: dto.isActive ?? true,
      isSystem: false,
      sortOrder: dto.sortOrder ?? 0,
      mappedColumn: null, // Dynamic fields always use JSONB
      createdBy: actorId,
    });
    const saved = await this.repo.save(item);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'custom_field_definition',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async update(
    id: string,
    dto: UpdateCustomFieldDto,
    actorId: string,
  ): Promise<CustomFieldDefinition> {
    const item = await this.findById(id);
    const oldValue = { ...item };

    // If label changes, update fieldKey too (only for non-system fields)
    if (dto.label && !item.isSystem) {
      const newKey = dto.label
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '_')
        .replace(/[^\w_]/g, '');

      // Check uniqueness of new key
      const existing = await this.repo
        .createQueryBuilder('cfd')
        .where('cfd.formTarget = :formTarget', { formTarget: item.formTarget })
        .andWhere('cfd.fieldKey = :fieldKey', { fieldKey: newKey })
        .andWhere('cfd.id != :id', { id })
        .andWhere('cfd.deletedAt IS NULL')
        .andWhere(
          item.accountId ? 'cfd.accountId = :accountId' : 'cfd.accountId IS NULL',
          item.accountId ? { accountId: item.accountId } : {},
        )
        .getOne();

      if (existing) {
        throw new ConflictException(`A field with key "${newKey}" already exists for this account`);
      }
      item.fieldKey = newKey;
    }

    // System fields: only allow label, isActive, and fieldType changes
    if (item.isSystem) {
      if (dto.label) item.label = dto.label;
      if (dto.isActive !== undefined) item.isActive = dto.isActive;
      if (dto.fieldType) item.fieldType = dto.fieldType as 'text' | 'select';
    } else {
      Object.assign(item, dto);
    }
    item.updatedBy = actorId;

    const updated = await this.repo.save(item);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'custom_field_definition',
      entityId: id,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const item = await this.findById(id);

    if (item.isSystem) {
      throw new BadRequestException('System fields cannot be deleted');
    }

    await this.checkIsInUse(item);
    await this.repo.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'custom_field_definition',
      entityId: id,
      actorId,
      oldValue: item,
    });
  }

  /**
   * Returns usage counts for all custom fields and their select options
   * within a given account. Used by the management UI to decide whether
   * Remove buttons should be shown.
   *
   * Runs at most 2 queries regardless of how many fields/options exist:
   *   Query 1 — mapped columns: one UNION ALL per column, grouped by value
   *   Query 2 — JSONB dynamic fields: single jsonb_each_text, grouped by key+value
   *
   * Field-level count = sum of all option counts (or distinct employee count for text fields).
   */
  async getUsageCounts(accountId: string, formTarget: string): Promise<FieldUsageCounts> {
    const defs = await this.findByAccountAndTarget(accountId, formTarget, true);
    if (defs.length === 0) return { fields: {}, options: {} };

    const fields: Record<string, number> = {};
    const options: Record<string, number> = {};

    // ── Query 1: All mapped columns in one shot ──
    // ALLOWED_MAPPED_COLUMNS is defined at module level and shared with checkIsInUse().

    const mappedDefs = defs.filter((d) => d.mappedColumn);
    if (mappedDefs.length > 0) {
      // Validate all mappedColumn values against the allowlist before interpolating as SQL identifiers
      for (const d of mappedDefs) {
        if (!ALLOWED_MAPPED_COLUMNS.has(d.mappedColumn!)) {
          throw new Error(`Unexpected mappedColumn value: ${d.mappedColumn}`);
        }
      }

      // Build a single UNION ALL query: one SELECT per mapped column.
      // accountId is bound as $1 (parameterised); column names are safe identifiers from allowlist.
      const unions = mappedDefs.map(
        (d) =>
          `SELECT '${d.fieldKey}' AS field_key, "${d.mappedColumn}" AS option_value, COUNT(*)::int AS count
           FROM "employees"
           WHERE "account_id" = $1 AND "deleted_at" IS NULL
             AND "${d.mappedColumn}" IS NOT NULL AND "${d.mappedColumn}" != ''
           GROUP BY "${d.mappedColumn}"`,
      );
      const rows: { field_key: string; option_value: string; count: number }[] =
        await this.dataSource.query(unions.join(' UNION ALL '), [accountId]);

      // Aggregate: field-level = sum of rows, option-level = individual rows
      for (const def of mappedDefs) {
        fields[def.fieldKey] = 0;
      }
      for (const row of rows) {
        fields[row.field_key] = (fields[row.field_key] ?? 0) + row.count;
        // Only populate option counts for select-type fields
        const def = mappedDefs.find((d) => d.fieldKey === row.field_key);
        if (def?.fieldType === 'select') {
          options[`employee_${row.field_key}::${row.option_value}`] = row.count;
        }
      }
    }

    // ── Query 2: All JSONB dynamic fields in one shot ──
    const dynamicDefs = defs.filter((d) => !d.mappedColumn);
    if (dynamicDefs.length > 0) {
      const dynamicKeys = dynamicDefs.map((d) => d.fieldKey);
      const rows: { field_key: string; option_value: string; count: number }[] =
        await this.dataSource.query(
          `SELECT kv.key AS field_key, kv.value AS option_value, COUNT(*)::int AS count
           FROM "employees", jsonb_each_text("custom_fields") AS kv
           WHERE "employees"."account_id" = $1
             AND "employees"."deleted_at" IS NULL
             AND kv.key = ANY($2)
             AND kv.value != ''
           GROUP BY kv.key, kv.value`,
          [accountId, dynamicKeys],
        );

      for (const def of dynamicDefs) {
        fields[def.fieldKey] = 0;
      }
      for (const row of rows) {
        fields[row.field_key] = (fields[row.field_key] ?? 0) + row.count;
        const def = dynamicDefs.find((d) => d.fieldKey === row.field_key);
        if (def?.fieldType === 'select') {
          options[`employee_${row.field_key}::${row.option_value}`] = row.count;
        }
      }
    }

    return { fields, options };
  }

  /**
   * Guards against deleting a custom field definition that is actively referenced
   * by employee records. Mirrors the checkIsInUse pattern in ReferenceDataService.
   * Note: softDelete() rejects system fields before reaching this method, so
   * field.accountId is guaranteed non-null for all callers.
   */
  private async checkIsInUse(field: CustomFieldDefinition): Promise<void> {
    if (field.accountId === null) {
      // System fields (accountId = null) are guarded by softDelete() before this
      // method is reached, but guard here defensively: WHERE account_id = NULL
      // never matches in PostgreSQL, so we must not proceed with a null value.
      return;
    }

    let rows: Array<{ exists: boolean }>;

    if (field.mappedColumn) {
      if (!ALLOWED_MAPPED_COLUMNS.has(field.mappedColumn)) {
        throw new Error(`Unexpected mappedColumn value: ${field.mappedColumn}`);
      }
      rows = await this.dataSource.query(
        `SELECT EXISTS (
           SELECT 1 FROM "employees"
           WHERE "${field.mappedColumn}" IS NOT NULL
             AND "${field.mappedColumn}" != ''
             AND "deleted_at" IS NULL
             AND "account_id" = $1
         ) AS "exists"`,
        [field.accountId],
      );
    } else {
      rows = await this.dataSource.query(
        `SELECT EXISTS (
           SELECT 1 FROM "employees"
           WHERE "custom_fields" ->> $1 IS NOT NULL
             AND "custom_fields" ->> $1 != ''
             AND "deleted_at" IS NULL
             AND "account_id" = $2
         ) AS "exists"`,
        [field.fieldKey, field.accountId],
      );
    }

    if (rows.length > 0 && rows[0]?.exists) {
      throw new ConflictException('This field is in use by employees and cannot be deleted');
    }
  }
}
