import { Entity, Column } from 'typeorm';
import { BaseEntity } from './base.entity';

@Entity('assessment_templates')
export class AssessmentTemplate extends BaseEntity {
  @Column({ type: 'varchar', length: 20, unique: true })
  code: string; // WOS, GAD7, PHQ9

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'jsonb' })
  questions: { id: number; text: string; options: { value: number; label: string }[] }[];

  @Column({ name: 'scoring_rules', type: 'jsonb' })
  scoringRules: { ranges: { min: number; max: number; label: string; riskLevel: string }[] };

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
