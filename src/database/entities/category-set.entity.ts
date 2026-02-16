import { Entity, Column } from 'typeorm';
import { BaseEntity } from './base.entity';

/**
 * Category set entity - Groups problem categories
 */
@Entity('category_sets')
export class CategorySet extends BaseEntity {
  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 20, unique: true })
  code: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
