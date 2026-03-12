import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Account } from './account.entity';

@Index(['accountId'])
@Index(['status'])
@Entity('contracts')
export class Contract extends BaseEntity {
  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ name: 'contract_number', type: 'varchar', length: 50, unique: true })
  contractNumber: string;

  @Column({ name: 'start_date', type: 'date' })
  startDate: Date;

  @Column({ name: 'end_date', type: 'date' })
  endDate: Date;

  @Column({ name: 'session_limit', type: 'int' })
  sessionLimit: number;

  @Column({ name: 'sessions_used', type: 'int', default: 0 })
  sessionsUsed: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;

  @Column({ name: 'program_type', type: 'varchar', length: 50, nullable: true })
  programType: string | null;

  @Column({ name: 'dependents_included', type: 'boolean', default: false })
  dependentsIncluded: boolean;

  @Column({ name: 'post_employment_days', type: 'int', default: 0 })
  postEmploymentDays: number;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'contract_type', type: 'varchar', length: 50, nullable: true })
  contractType: string | null;

  @Column({ name: 'client_type', type: 'varchar', length: 50, nullable: true })
  clientType: string | null;

  @Column({ type: 'varchar', length: 10, default: 'PHP' })
  currency: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  rate: number | null;

  @Column({ name: 'rate_type', type: 'varchar', length: 50, nullable: true })
  rateType: string | null;

  @Column({ name: 'data_destruction_required', type: 'boolean', default: false })
  dataDestructionRequired: boolean;

  @Column({ name: 'retention_period_months', type: 'int', nullable: true })
  retentionPeriodMonths: number | null;

  @Column({ name: 'premium_access', type: 'boolean', default: false })
  premiumAccess: boolean;
}

export const CONTRACT_STATUS = ['draft', 'active', 'expired', 'terminated'] as const;
export type ContractStatus = (typeof CONTRACT_STATUS)[number];
