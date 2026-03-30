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

  @Column({ name: 'contracted_headcount', type: 'int', default: 0 })
  contractedHeadcount: number;

  /** Optional one-time mobilization fee charged at contract start. null = not applicable. */
  @Column({ name: 'mobilization_fee', type: 'decimal', precision: 12, scale: 2, nullable: true })
  mobilizationFee: number | null;

  @Column({ name: 'mobilization_fee_notes', type: 'text', nullable: true })
  mobilizationFeeNotes: string | null;

  /**
   * Allowed sessions per service type for this contract.
   *
   * New format (v2): uses `modalities[]` + `modalityPrices` for dynamic reference-data values.
   * Legacy format (v1): uses `modality` string + `faceToFacePrice` / `onlinePrice`.
   * Both shapes coexist in the JSONB column for backward compatibility.
   */
  @Column({ name: 'service_type_allocations', type: 'jsonb', nullable: true })
  serviceTypeAllocations:
    | {
        serviceCodeId: string;
        billingType: 'plan' | 'ppu';
        /** New: array of active modality reference-data values. */
        modalities?: string[];
        /** New: per-modality prices keyed by reference-data value. */
        modalityPrices?: Record<string, number | null> | null;
        /** Legacy: single modality string ('face_to_face' | 'online' | 'both'). */
        modality?: string;
        /** Legacy: price per face-to-face session. */
        faceToFacePrice?: number | null;
        /** Legacy: price per online session. */
        onlinePrice?: number | null;
        sessionLimit: number | null; // null = unlimited
      }[]
    | null;

  // G2-B
  @Column({ name: 'billing_frequency', type: 'varchar', length: 30, nullable: true })
  billingFrequency: string | null;

  @Column({ name: 'billing_timing', type: 'varchar', length: 30, nullable: true })
  billingTiming: string | null;

  // G2-C
  @Column({ name: 'post_employment_sessions_allowed', type: 'int', nullable: true })
  postEmploymentSessionsAllowed: number | null;

  // G2-D
  @Column({ name: 'cases_completion_window_months', type: 'int', nullable: true })
  casesCompletionWindowMonths: number | null;

  // G2-E
  @Column({ name: 'is_extension', type: 'boolean', default: false })
  isExtension: boolean;
}

export const CONTRACT_STATUS = ['draft', 'active', 'expired', 'terminated'] as const;
export type ContractStatus = (typeof CONTRACT_STATUS)[number];

export const BILLING_FREQUENCY = [
  'monthly',
  'quarterly',
  'semi_annual',
  'annual',
  'one_time',
] as const;
export const BILLING_TIMING = ['advance', 'arrears'] as const;
