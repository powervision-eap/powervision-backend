import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { CriticalCase } from './critical-case.entity';

@Entity('safety_plans')
export class SafetyPlan extends BaseEntity {
  @Column({ name: 'critical_case_id', type: 'uuid' })
  criticalCaseId: string;

  @ManyToOne(() => CriticalCase, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'critical_case_id' })
  criticalCase: CriticalCase;

  @Column({ name: 'warning_signals', type: 'jsonb', nullable: true })
  warningSignals: string[] | null;

  @Column({ name: 'coping_strategies', type: 'jsonb', nullable: true })
  copingStrategies: string[] | null;

  @Column({ name: 'support_contacts', type: 'jsonb', nullable: true })
  supportContacts: Record<string, string>[] | null;

  @Column({ name: 'emergency_contacts', type: 'jsonb', nullable: true })
  emergencyContacts: Record<string, string>[] | null;

  @Column({ name: 'environment_safety_steps', type: 'text', nullable: true })
  environmentSafetySteps: string | null;

  @Column({ name: 'agreed_by_employee', type: 'boolean', default: false })
  agreedByEmployee: boolean;

  @Column({ name: 'agreed_at', type: 'timestamptz', nullable: true })
  agreedAt: Date | null;

  @Column({ name: 'review_date', type: 'date', nullable: true })
  reviewDate: Date | null;
}
