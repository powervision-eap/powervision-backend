import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Case } from './case.entity';
import { Provider } from './provider.entity';

@Index(['caseId'])
@Index(['providerId'])
@Index(['scheduledAt'])
@Entity('sessions')
export class Session extends BaseEntity {
  @Column({ name: 'case_id', type: 'uuid' })
  caseId: string;

  @ManyToOne(() => Case, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'case_id' })
  case: Case;

  @Column({ name: 'provider_id', type: 'uuid' })
  providerId: string;

  @ManyToOne(() => Provider, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'provider_id' })
  provider: Provider;

  @Column({ name: 'session_number', type: 'int' })
  sessionNumber: number;

  @Column({ name: 'scheduled_at', type: 'timestamptz' })
  scheduledAt: Date;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  duration: number | null;

  @Column({ type: 'varchar', length: 20, default: 'scheduled' })
  status: string;

  @Column({ name: 'session_type', type: 'varchar', length: 50, nullable: true })
  sessionType: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  attendance: string | null; // completed | no_show | cancelled | rescheduled

  @Column({ name: 'problem_category_id', type: 'uuid', nullable: true })
  problemCategoryId: string | null;

  @Column({ name: 'follow_up_required', type: 'boolean', default: false })
  followUpRequired: boolean;

  @Column({ name: 'follow_up_notes', type: 'text', nullable: true })
  followUpNotes: string | null;

  @Column({ name: 'cancellation_reason', type: 'varchar', length: 500, nullable: true })
  cancellationReason: string | null;

  @Column({ name: 'cancelled_by', type: 'varchar', length: 20, nullable: true })
  cancelledBy: string | null; // client | provider

  @Column({ name: 'no_show_notes', type: 'text', nullable: true })
  noShowNotes: string | null;

  @Column({ name: 'outlook_event_id', type: 'varchar', length: 512, nullable: true })
  outlookEventId: string | null;
}

export const SESSION_STATUS = ['scheduled', 'completed', 'cancelled', 'no_show'] as const;
export type SessionStatus = (typeof SESSION_STATUS)[number];
