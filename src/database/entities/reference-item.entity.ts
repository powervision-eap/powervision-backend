import { Entity, Column, Index, Unique } from 'typeorm';
import { BaseEntity } from './base.entity';

/**
 * ReferenceItem entity — generic lookup table for admin-managed dropdown values.
 *
 * Super Admins can add/edit/archive rows without code deployments.
 * Each row belongs to a `category` (e.g. `license_type`, `specialization`)
 * and carries a machine-readable `value` plus a human-readable `label`.
 *
 * Known limitation: the in-service cache lives in a single Node.js process.
 * If the backend scales to multiple pods, bust the whole map across all pods
 * requires a Redis-backed cache (planned follow-up ticket).
 */
@Unique(['category', 'value'])
@Index(['category'])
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
}
