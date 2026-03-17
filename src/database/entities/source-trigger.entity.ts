import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';

@Entity('source_triggers')
export class SourceTrigger extends BaseEntity {
  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 20, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  type: string | null; // work | partner | family | personal | no_show

  @Column({ type: 'int', default: 0 })
  sequence: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'parent_trigger_id', type: 'uuid', nullable: true })
  parentTriggerId: string | null;

  @ManyToOne(() => SourceTrigger, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_trigger_id' })
  parentTrigger: SourceTrigger | null;
}

export const SOURCE_TRIGGER_TYPE = ['work', 'partner', 'family', 'personal', 'no_show'] as const;
export type SourceTriggerType = (typeof SOURCE_TRIGGER_TYPE)[number];
