import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Contract } from './contract.entity';
import { ServiceCode } from './service-code.entity';

/**
 * Program scope entity - Service config per contract
 * Maps which services are available under each contract
 */
@Entity('program_scopes')
export class ProgramScope extends BaseEntity {
  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @ManyToOne(() => Contract, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @Column({ name: 'service_code_id', type: 'uuid' })
  serviceCodeId: string;

  @ManyToOne(() => ServiceCode, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'service_code_id' })
  serviceCode: ServiceCode;

  @Column({ type: 'varchar', length: 30 })
  mode: string; // face_to_face | virtual | phone | chat

  @Column({ name: 'sub_modality', type: 'varchar', length: 50, nullable: true })
  subModality: string | null;

  @Column({ name: 'sessions_included_employee', type: 'int', default: 0 })
  sessionsIncludedEmployee: number;

  @Column({ name: 'sessions_included_dependent', type: 'int', default: 0 })
  sessionsIncludedDependent: number;

  @Column({ name: 'ppu_available', type: 'boolean', default: false })
  ppuAvailable: boolean;

  @Column({ name: 'ppu_rate', type: 'decimal', precision: 10, scale: 2, nullable: true })
  ppuRate: number | null;

  @Column({ name: 'service_type', type: 'varchar', length: 50, nullable: true })
  serviceType: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}

export const PROGRAM_SCOPE_MODE = ['face_to_face', 'virtual', 'phone', 'chat', 'email'] as const;
export type ProgramScopeMode = (typeof PROGRAM_SCOPE_MODE)[number];

export const PROGRAM_SCOPE_SUB_MODALITY: Record<string, string[]> = {
  face_to_face: ['office', 'home_visit', 'field'],
  virtual: ['zoom', 'teams', 'google_meet'],
  phone: ['landline', 'mobile', 'viber', 'whatsapp'],
  chat: ['in_app', 'viber', 'messenger', 'whatsapp'],
  email: ['standard'],
};
