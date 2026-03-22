import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Provider } from './provider.entity';

/**
 * ServiceAssignment — links a Provider/Counselor to an Account (and optionally a ServiceCode).
 * Replaces the ad-hoc provider assignment logic with a proper join table.
 */
@Index(['providerId', 'accountId'])
@Index(['providerId'])
@Index(['accountId'])
@Entity('service_assignments')
export class ServiceAssignment extends BaseEntity {
  @Column({ name: 'provider_id', type: 'uuid' })
  providerId: string;

  @ManyToOne(() => Provider, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'provider_id' })
  provider: Provider;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @Column({ name: 'service_code_id', type: 'uuid', nullable: true })
  serviceCodeId: string | null;

  @Column({ name: 'is_primary', type: 'boolean', default: false })
  isPrimary: boolean;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
