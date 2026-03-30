import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Account } from './account.entity';

export const CUSTOM_FIELD_TYPES = ['text', 'select'] as const;
export type CustomFieldType = (typeof CUSTOM_FIELD_TYPES)[number];

/**
 * CustomFieldDefinition — defines a dynamic form field for a given account.
 *
 * Admins can create fields of type 'text' (free-text input) or 'select' (dropdown).
 * For 'select' fields, the dropdown options are stored in `reference_items` using
 * the convention category = `employee_{fieldKey}` + accountId.
 *
 * Scoping:
 *   accountId = NULL   → global field visible to all accounts (seeded defaults)
 *   accountId = <uuid> → account-specific field
 *
 * The 5 default employee fields (department, division, work_location, business_unit, entity)
 * are seeded as global + isSystem = true so they cannot be deleted.
 *
 * `mappedColumn` (nullable) links a field definition to a native employee table column.
 * The 5 seeded fields set this so values flow to their dedicated DB columns.
 * New dynamic fields leave it NULL — values are stored in employee.custom_fields JSONB.
 */
@Index(['accountId', 'formTarget'])
@Index(['formTarget', 'fieldKey', 'accountId'], { unique: true, where: '"deleted_at" IS NULL' })
@Entity('custom_field_definitions')
export class CustomFieldDefinition extends BaseEntity {
  /**
   * NULL = global (visible to all accounts), uuid = account-specific.
   */
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId: string | null;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account | null;

  /** Which form this field appears on, e.g. 'employee'. Extensible for future forms. */
  @Column({ name: 'form_target', type: 'varchar', length: 50 })
  formTarget: string;

  /** Machine key — slugified, e.g. 'department', 'favorite_color'. */
  @Column({ name: 'field_key', type: 'varchar', length: 100 })
  fieldKey: string;

  /** Human-readable label shown in the form. */
  @Column({ type: 'varchar', length: 255 })
  label: string;

  /** 'text' = free-text input, 'select' = dropdown with options from reference_items. */
  @Column({ name: 'field_type', type: 'varchar', length: 20 })
  fieldType: CustomFieldType;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  /** System fields are seeded defaults — cannot be deleted. */
  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  /**
   * If set, this field maps to a native column on the employee table
   * (e.g. 'department', 'division'). Values are written to that column directly.
   * If NULL, values are stored in employee.custom_fields JSONB under fieldKey.
   */
  @Column({ name: 'mapped_column', type: 'varchar', length: 100, nullable: true })
  mappedColumn: string | null;
}
