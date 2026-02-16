import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Employee } from './employee.entity';

/**
 * Push notification token entity - Mobile device tokens for APNS/FCM
 */
@Entity('push_notification_tokens')
export class PushNotificationToken extends BaseEntity {
  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'employee_id' })
  employee: Employee;

  @Column({ type: 'varchar', length: 10 })
  platform: string; // ios | android

  @Column({ type: 'varchar', length: 500 })
  token: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}

export const PUSH_PLATFORM = ['ios', 'android'] as const;
export type PushPlatform = (typeof PUSH_PLATFORM)[number];
