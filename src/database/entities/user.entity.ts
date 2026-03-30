import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { Exclude } from 'class-transformer';
import { BaseEntity } from './base.entity';
import { Role } from './role.entity';
import { Account } from './account.entity';

/**
 * User entity - System users (admins, managers, consultants, HR POCs)
 * Single Responsibility: Manages user authentication and profile data only
 */
@Entity('users')
@Index(['deletedAt'])
@Index(['email', 'deletedAt'])
@Index(['roleId'])
@Index(['entraId'])
export class User extends BaseEntity {
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Exclude()
  @Column({ name: 'password_hash', type: 'varchar', length: 255, select: false })
  passwordHash: string;

  @Column({ name: 'first_name', type: 'varchar', length: 100 })
  firstName: string;

  @Column({ name: 'last_name', type: 'varchar', length: 100 })
  lastName: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  role: string | null;

  @Column({ name: 'role_id', type: 'uuid', nullable: true })
  roleId: string | null;

  @ManyToOne(() => Role, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'role_id' })
  roleEntity: Role | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'is_first_login', type: 'boolean', default: true })
  isFirstLogin: boolean;

  /**
   * Defense-in-depth: @Exclude() prevents ClassSerializerInterceptor from serializing
   * this field in generic responses (e.g., admin user lists, audit logs).
   *
   * Exception: getProfile() in AuthService explicitly includes mfaEnabled in its
   * ProfileResponseDto — users must be able to see their own MFA status (HIPAA-aligned).
   * The DTO acts as an explicit opt-in allowlist; @Exclude() here is the safe default
   * for all other serialization paths.
   */
  @Exclude()
  @Column({ name: 'mfa_enabled', type: 'boolean', default: false })
  mfaEnabled: boolean;

  @Column({ name: 'password_changed_at', type: 'timestamptz', nullable: true })
  passwordChangedAt: Date | null;

  @Exclude()
  @Column({ name: 'failed_login_attempts', type: 'int', default: 0 })
  failedLoginAttempts: number;

  @Exclude()
  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Exclude()
  @Column({ name: 'entra_id', type: 'varchar', length: 255, nullable: true })
  entraId: string | null;

  @Exclude()
  @Column({ name: 'refresh_token', type: 'varchar', length: 500, nullable: true, select: false })
  refreshToken: string | null;

  @Column({ name: 'avatar_url', type: 'varchar', length: 500, nullable: true })
  avatarUrl: string | null;

  @Column({ name: 'is_provider', type: 'boolean', default: false })
  isProvider: boolean;

  @Column({ name: 'is_hr_poc', type: 'boolean', default: false })
  isHrPoc: boolean;

  /**
   * Account scoping — ties employee / HR POC users to a specific company.
   * Null for admin/consultant users who have cross-account access.
   * Included in the JWT payload so frontend + backend can scope data access.
   */
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId: string | null;

  @ManyToOne(() => Account, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'account_id' })
  account: Account | null;
}
