import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Account } from './account.entity';

/**
 * ReferenceItem entity — generic lookup table for admin-managed dropdown values.
 *
 * Super Admins can add/edit/archive rows without code deployments.
 * Each row belongs to a `category` (e.g. `license_type`, `specialization`)
 * and carries a machine-readable `value` plus a human-readable `label`.
 *
 * Scoping:
 *   accountId = NULL  → global item visible to all accounts
 *   accountId = <uuid> → account-scoped item visible only to that account's dropdowns
 *
 * Uniqueness is enforced by two partial indexes (see migration 1776600000000):
 *   UQ_reference_items_category_value_global  — for global rows  (account_id IS NULL)
 *   UQ_reference_items_category_value_account — for scoped rows  (account_id IS NOT NULL)
 * The @Unique class decorator was removed to avoid conflicting with those partial indexes.
 *
 * Known limitation: the in-service cache lives in a single Node.js process.
 * If the backend scales to multiple pods, bust the whole map across all pods
 * requires a Redis-backed cache (planned follow-up ticket).
 */
@Index(['category'])
@Index(['category', 'accountId'])
@Entity('reference_items')
export class ReferenceItem extends BaseEntity {
  @Column({ type: 'varchar', length: 100 })
  category: string;

  /** Machine key (e.g. `lpc`, `full_time`) — immutable after creation */
  @Column({ type: 'varchar', length: 100 })
  value: string;

  /** Human-readable display label (e.g. `LPC - Licensed Professional Counselor`) */
  @Column({ type: 'varchar', length: 255 })
  label: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  /**
   * System-managed items are protected from deletion.
   * These are seeded by migrations and represent core platform values
   * that would break existing records if removed.
   */
  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean;

  /** Arbitrary JSON metadata for future extension (e.g. colour codes, icons) */
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  /**
   * NULL  → global item (visible to all accounts)
   * <uuid> → account-scoped item (visible only to that account)
   */
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId: string | null;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account | null;
}
