import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { CategorySet } from './category-set.entity';

@Entity('problem_categories')
export class ProblemCategory extends BaseEntity {
  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 20, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ name: 'category_set_id', type: 'uuid', nullable: true })
  categorySetId: string | null;

  @ManyToOne(() => CategorySet, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'category_set_id' })
  categorySet: CategorySet | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  type: string | null; // personal | work | family

  @Column({ type: 'int', default: 0 })
  sequence: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'parent_category_id', type: 'uuid', nullable: true })
  parentCategoryId: string | null;

  @ManyToOne(() => ProblemCategory, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_category_id' })
  parentCategory: ProblemCategory | null;
}

export const PROBLEM_CATEGORY_TYPE = ['personal', 'work', 'family', 'partner'] as const;
export type ProblemCategoryType = (typeof PROBLEM_CATEGORY_TYPE)[number];
