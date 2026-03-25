import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { User } from './user.entity';

@Index(['isActive'])
@Entity('providers')
export class Provider extends BaseEntity {
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column({ name: 'first_name', type: 'varchar', length: 100 })
  firstName: string;

  @Column({ name: 'last_name', type: 'varchar', length: 100 })
  lastName: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone: string | null;

  @Column({ name: 'work_phone', type: 'varchar', length: 50, nullable: true })
  workPhone: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  title: string | null;

  @Column({ name: 'license_number', type: 'varchar', length: 100, nullable: true, unique: true })
  licenseNumber: string | null;

  @Column({ name: 'license_type_value', type: 'varchar', length: 100, nullable: true })
  licenseTypeValue: string | null;

  @Column({ type: 'jsonb', nullable: true })
  licenses: { licenseNumber?: string; licenseType?: string; licenseExpiration?: string }[] | null;

  @Column({ type: 'jsonb', nullable: true })
  specializations: string[] | null;

  @Column({ name: 'specialization_notes', type: 'varchar', length: 500, nullable: true })
  specializationNotes: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  credentials: string | null;

  @Column({ name: 'photo_url', type: 'varchar', length: 500, nullable: true })
  photoUrl: string | null;

  @Column({ type: 'text', nullable: true })
  bio: string | null;

  @Column({ name: 'max_caseload', type: 'int', default: 20 })
  maxCaseload: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'personnel_id', type: 'varchar', length: 50, nullable: true, unique: true })
  personnelId: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  team: string | null;

  @Column({ type: 'jsonb', nullable: true })
  activities: string[] | null;

  @Column({ name: 'service_types', type: 'jsonb', nullable: true })
  serviceTypes: string[] | null;

  @Column({ name: 'start_date', type: 'date', nullable: true })
  startDate: Date | null;

  @Column({ name: 'end_date', type: 'date', nullable: true })
  endDate: Date | null;

  @Column({ name: 'provider_status', type: 'varchar', length: 30, default: 'active' })
  providerStatus: string;

  @Column({ name: 'provider_type_value', type: 'varchar', length: 100, nullable: true })
  providerTypeValue: string | null;

  @Column({ type: 'jsonb', nullable: true })
  educations:
    | { degree?: string; institution?: string; fieldOfStudy?: string; yearGraduated?: string }[]
    | null;

  @Column({ type: 'jsonb', nullable: true })
  certifications:
    | {
        certificationName?: string;
        issuingOrganization?: string;
        certificationNumber?: string;
        issueDate?: string;
        expiryDate?: string;
      }[]
    | null;

  /**
   * Languages the provider can conduct sessions in.
   * Stores reference-data values from category `language` (e.g. `en`, `fil`, `ceb`).
   */
  @Column({ type: 'jsonb', nullable: true })
  languages: string[] | null;

  /**
   * Dialects the provider can use during sessions.
   * Stores reference-data values from category `dialect` (e.g. `tagalog`, `cebuano`).
   */
  @Column({ type: 'jsonb', nullable: true })
  dialects: string[] | null;

  /**
   * Session delivery modalities the provider supports.
   * Stores reference-data values from category `modality`
   * (e.g. `online`, `face_to_face`, `pv_office`, `client_office`).
   */
  @Column({ name: 'session_modes', type: 'jsonb', nullable: true })
  sessionModes: string[] | null;
}

export const PROVIDER_STATUS = [
  'active',
  'inactive',
  'onboarding',
  'probationary',
  'on_leave',
  'suspended',
  'do_not_assign',
  'terminated',
  'resigned',
  'non_compliant',
  'pending_renewal',
] as const;
export type ProviderStatusType = (typeof PROVIDER_STATUS)[number];

// PROVIDER_SPECIALIZATIONS removed — specialization options are now managed
// as configurable reference data in the `reference_items` table
// (category: 'specialization').  Use GET /v1/reference-data/category/specialization.
