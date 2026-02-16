import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Employee } from './employee.entity';
import { Account } from './account.entity';
import { Case } from './case.entity';
import { User } from './user.entity';

@Index(['callerId'])
@Entity('hotline_logs')
export class HotlineLog extends BaseEntity {
  @Column({ name: 'caller_id', type: 'uuid', nullable: true })
  callerId: string | null;

  @ManyToOne(() => Employee, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'caller_id' })
  caller: Employee | null;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ name: 'caller_name', type: 'varchar', length: 200, nullable: true })
  callerName: string | null;

  @Column({ name: 'caller_phone', type: 'varchar', length: 50, nullable: true })
  callerPhone: string | null;

  @Column({ name: 'call_type', type: 'varchar', length: 50 })
  callType: string;

  @Column({ type: 'text', nullable: true })
  summary: string | null;

  @Column({ name: 'case_id', type: 'uuid', nullable: true })
  caseId: string | null;

  @ManyToOne(() => Case, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'case_id' })
  case: Case | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  channel: string | null; // globe | smart | viber | landline

  @Column({ type: 'varchar', length: 20, nullable: true })
  mode: string | null; // voice | chat | video

  @Column({ name: 'contact_type', type: 'varchar', length: 20, nullable: true })
  contactType: string | null; // employee | dependent | hr_poc | unknown

  @Column({ name: 'duration_seconds', type: 'int', nullable: true })
  durationSeconds: number | null;

  @Column({ name: 'call_started_at', type: 'timestamptz', nullable: true })
  callStartedAt: Date | null;

  @Column({ name: 'call_ended_at', type: 'timestamptz', nullable: true })
  callEndedAt: Date | null;

  @Column({ name: 'is_late_log', type: 'boolean', default: false })
  isLateLog: boolean;

  @Column({ name: 'received_by', type: 'uuid' })
  receivedBy: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'received_by' })
  receiver: User;
}

export const CALL_TYPE = ['crisis', 'information', 'referral', 'follow_up'] as const;
export type CallType = (typeof CALL_TYPE)[number];
