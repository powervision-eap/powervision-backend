import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

/**
 * Audit Log entity - Immutable audit trail (NO soft delete)
 * Single Responsibility: Records all data mutations for SOC 2 compliance
 */
@Index(['entityType', 'entityId'])
@Index(['actorId'])
@Index(['createdAt'])
@Index(['action'])
@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  action: string;

  @Column({ name: 'entity_type', type: 'varchar', length: 50 })
  entityType: string;

  /**
   * Entity ID - null for auth/system events without specific entity targets
   * (e.g., LOGIN, LOGOUT, PASSWORD_RESET_REQUESTED)
   */
  @Column({ name: 'entity_id', type: 'uuid', nullable: true })
  entityId: string | null;

  @Column({ name: 'actor_id', type: 'uuid' })
  actorId: string;

  @Column({ name: 'old_value', type: 'text', nullable: true })
  oldValue: string | null;

  @Column({ name: 'new_value', type: 'text', nullable: true })
  newValue: string | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ipAddress: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 500, nullable: true })
  userAgent: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

export const AUDIT_ACTION = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'VIEW',
  'LOGIN',
  'LOGOUT',
  'LOGIN_MFA_REQUIRED',
  'LOGIN_MFA_VERIFIED',
  'LOGIN_ENTRA_ID',
  'PASSWORD_CHANGED',
  'INITIAL_PASSWORD_SET',
  'PASSWORD_RESET_REQUESTED',
  'PASSWORD_RESET_COMPLETED',
  'MOBILE_REGISTER',
  'MOBILE_LOGIN',
  'MOBILE_LOGIN_MFA_REQUIRED',
  'USER_UNLOCKED',
  'ACCOUNT_LOCKED',
  'LOGIN_FAILED',
  'USER_REGISTERED',
  'PROFILE_PHOTO_UPLOADED',
  'PROFILE_PHOTO_DELETED',
  'OTP_VERIFIED',
  'EXPORT_REQUESTED',
  'GENERATE_CODE',
] as const;
export type AuditAction = (typeof AUDIT_ACTION)[number];
