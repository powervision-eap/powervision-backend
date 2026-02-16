import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Account } from './account.entity';
import { AssessmentTemplate } from './assessment-template.entity';

@Entity('account_assessment_configs')
export class AccountAssessmentConfig extends BaseEntity {
  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ name: 'template_id', type: 'uuid' })
  templateId: string;

  @ManyToOne(() => AssessmentTemplate, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'template_id' })
  template: AssessmentTemplate;

  @Column({ name: 'is_enabled', type: 'boolean', default: true })
  isEnabled: boolean;

  @Column({ name: 'is_mandatory', type: 'boolean', default: false })
  isMandatory: boolean;

  @Column({ type: 'varchar', length: 30, default: 'per_session' })
  frequency: string; // per_session | intake_only | monthly
}

export const ASSESSMENT_FREQUENCY = ['per_session', 'intake_only', 'monthly'] as const;
export type AssessmentFrequency = (typeof ASSESSMENT_FREQUENCY)[number];
