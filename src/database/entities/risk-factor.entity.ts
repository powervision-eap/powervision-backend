import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { CriticalCase } from './critical-case.entity';

@Entity('risk_factors')
export class RiskFactor extends BaseEntity {
  @Column({ name: 'critical_case_id', type: 'uuid' })
  criticalCaseId: string;

  @ManyToOne(() => CriticalCase, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'critical_case_id' })
  criticalCase: CriticalCase;

  @Column({ type: 'varchar', length: 20 })
  type: string; // risk | protective

  @Column({ type: 'varchar', length: 500 })
  factor: string;

  @Column({ name: 'is_checked', type: 'boolean', default: false })
  isChecked: boolean;

  @Column({ type: 'text', nullable: true })
  notes: string | null;
}

export const RISK_FACTOR_TYPE = ['risk', 'protective'] as const;
export type RiskFactorType = (typeof RISK_FACTOR_TYPE)[number];
