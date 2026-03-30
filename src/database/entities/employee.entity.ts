import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Account } from './account.entity';
import { User } from './user.entity';
import { Role } from './role.entity';

@Index(['accountId'])
@Index(['employeeNumber', 'accountId'])
@Index(['status'])
// Partial unique index — enforced by migration 1776300000000.
// Documents the DB constraint for TypeORM introspection; the migration is authoritative.
@Index(['email'], { unique: true, where: '"email" IS NOT NULL AND "deleted_at" IS NULL' })
@Entity('employees')
export class Employee extends BaseEntity {
  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ name: 'employee_number', type: 'varchar', length: 50, unique: true })
  employeeNumber: string;

  @Column({ name: 'first_name', type: 'varchar', length: 100 })
  firstName: string;

  @Column({ name: 'last_name', type: 'varchar', length: 100 })
  lastName: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  department: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  position: string | null;

  @Column({ name: 'company_code', type: 'varchar', length: 20, nullable: true })
  companyCode: string | null;

  @Column({ name: 'avatar_url', type: 'varchar', length: 500, nullable: true })
  avatarUrl: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  nickname: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  gender: string | null;

  @Column({ name: 'date_of_birth', type: 'date', nullable: true })
  dateOfBirth: Date | null;

  @Column({ name: 'civil_status', type: 'varchar', length: 20, nullable: true })
  civilStatus: string | null;

  @Column({ name: 'emergency_contact_name', type: 'varchar', length: 200, nullable: true })
  emergencyContactName: string | null;

  @Column({ name: 'emergency_contact_phone', type: 'varchar', length: 50, nullable: true })
  emergencyContactPhone: string | null;

  @Column({ name: 'emergency_contact_relationship', type: 'varchar', length: 100, nullable: true })
  emergencyContactRelationship: string | null;

  @Column({ name: 'password_hash', type: 'varchar', length: 255, nullable: true, select: false })
  passwordHash: string | null;

  @Column({ name: 'notification_preferences', type: 'jsonb', nullable: true })
  notificationPreferences: Record<string, boolean> | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: string;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt: Date | null;

  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approvedBy: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approved_by' })
  approver: User | null;

  @Column({ name: 'hire_date', type: 'date', nullable: true })
  hireDate: Date | null;

  @Column({ name: 'separation_date', type: 'date', nullable: true })
  separationDate: Date | null;

  @Column({ name: 'terminated_date', type: 'date', nullable: true })
  terminatedDate: Date | null;

  @Column({ name: 'source_of_eap_info', type: 'varchar', length: 100, nullable: true })
  sourceOfEapInfo: string | null;

  @Column({ name: 'office_location', type: 'varchar', length: 255, nullable: true })
  officeLocation: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  division: string | null;

  @Column({ name: 'business_unit', type: 'varchar', length: 100, nullable: true })
  businessUnit: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  entity: string | null;

  /** Dynamic custom field values — keyed by CustomFieldDefinition.fieldKey */
  @Column({ name: 'custom_fields', type: 'jsonb', default: '{}' })
  customFields: Record<string, string>;

  /**
   * Role assigned to this employee for mobile-app RBAC.
   * Defaults to Regular_User for all client employees.
   * Internal PV staff with mobile access (e.g., EAPIntakeSupport_Staff)
   * have their role set explicitly during onboarding.
   */
  @Column({ name: 'role_id', type: 'uuid', nullable: true })
  roleId: string | null;

  @ManyToOne(() => Role, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'role_id' })
  roleEntity: Role | null;
}

export const EMPLOYEE_STATUS = ['pending', 'active', 'inactive', 'separated'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUS)[number];
