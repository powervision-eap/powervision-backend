import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from './base.entity';

/**
 * Generic key-value store for application-wide system settings.
 * Each row represents a single configuration value serialised as text.
 *
 * Keys follow a dot-namespaced convention:
 *   session.timeout.admin_minutes
 *   session.timeout.default_minutes
 */
@Entity('system_settings')
export class SystemSetting extends BaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 120 })
  key: string;

  @Column({ type: 'text' })
  value: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  description: string | null;
}
