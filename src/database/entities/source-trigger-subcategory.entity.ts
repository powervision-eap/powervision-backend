import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { SourceTrigger } from './source-trigger.entity';

@Entity('source_trigger_subcategories')
export class SourceTriggerSubcategory extends BaseEntity {
  @Column({ name: 'trigger_id', type: 'uuid' })
  triggerId: string;

  @ManyToOne(() => SourceTrigger, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'trigger_id' })
  trigger: SourceTrigger;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 20, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
