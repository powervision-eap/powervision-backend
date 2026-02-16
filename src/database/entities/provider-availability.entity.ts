import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Provider } from './provider.entity';

/**
 * Provider availability entity - Counselor schedules
 */
@Index(['providerId'])
@Index(['specificDate'])
@Entity('provider_availabilities')
export class ProviderAvailability extends BaseEntity {
  @Column({ name: 'provider_id', type: 'uuid' })
  providerId: string;

  @ManyToOne(() => Provider, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'provider_id' })
  provider: Provider;

  @Column({ name: 'day_of_week', type: 'int', nullable: true })
  dayOfWeek: number | null; // 0=Sun, 6=Sat (null if specificDate)

  @Column({ name: 'start_time', type: 'time' })
  startTime: string;

  @Column({ name: 'end_time', type: 'time' })
  endTime: string;

  @Column({ name: 'is_recurring', type: 'boolean', default: true })
  isRecurring: boolean;

  @Column({ name: 'specific_date', type: 'date', nullable: true })
  specificDate: Date | null;

  @Column({ name: 'is_blocked', type: 'boolean', default: false })
  isBlocked: boolean;

  @Column({ type: 'varchar', length: 500, nullable: true })
  reason: string | null;
}
