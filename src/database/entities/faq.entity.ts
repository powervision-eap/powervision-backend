import { Entity, Column } from 'typeorm';
import { BaseEntity } from './base.entity';

/**
 * FAQ entity - Help content for mobile app
 */
@Entity('faqs')
export class Faq extends BaseEntity {
  @Column({ type: 'varchar', length: 100 })
  category: string;

  @Column({ type: 'text' })
  question: string;

  @Column({ type: 'text' })
  answer: string;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
