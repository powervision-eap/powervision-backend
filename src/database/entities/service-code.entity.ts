import { Entity, Column } from 'typeorm';
import { BaseEntity } from './base.entity';

@Entity('service_codes')
export class ServiceCode extends BaseEntity {
  @Column({ type: 'varchar', length: 20, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 50 })
  category: string;

  @Column({ name: 'request_processor_email', type: 'varchar', length: 255, nullable: true })
  requestProcessorEmail: string | null;

  @Column({ name: 'include_in_utilization', type: 'boolean', default: false })
  includeInUtilization: boolean;

  @Column({ name: 'include_in_program_rate', type: 'boolean', default: false })
  includeInProgramRate: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'service_recipient', type: 'varchar', length: 30, nullable: true })
  serviceRecipient: string | null;
}

export const SERVICE_RECIPIENT = ['employee', 'dependent', 'both'] as const;
