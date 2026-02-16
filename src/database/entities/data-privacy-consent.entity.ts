import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Employee } from './employee.entity';

/**
 * Data privacy consent entity - Tracks employee consent to data processing
 * Required for HIPAA + Philippine Data Privacy Act (RA 10173) compliance
 */
@Index(['employeeId'])
@Entity('data_privacy_consents')
export class DataPrivacyConsent extends BaseEntity {
  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'employee_id' })
  employee: Employee;

  @Column({ type: 'varchar', length: 20 })
  version: string;

  @Column({ name: 'consent_text', type: 'text' })
  consentText: string;

  @Column({ name: 'is_accepted', type: 'boolean', default: false })
  isAccepted: boolean;

  @Column({ name: 'accepted_at', type: 'timestamptz', nullable: true })
  acceptedAt: Date | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ipAddress: string | null;
}
