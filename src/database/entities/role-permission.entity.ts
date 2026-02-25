import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, Unique } from 'typeorm';
import { Role } from './role.entity';

/**
 * RolePermission entity — maps role → module → CRUD permissions + scope
 *
 * Uses industry-standard CRUD flags for flexible permission configuration:
 *  - can_navigate: Can see the module in navigation
 *  - can_read:     Can view/read data in this module
 *  - can_create:   Can create new records
 *  - can_update:   Can edit existing records
 *  - can_delete:   Can delete records
 *  - is_restricted: If true, user can only access their own records (ownership scope)
 *
 * Single Responsibility: per-module access configuration for a role
 */
@Entity('role_permissions')
@Unique(['roleId', 'module'])
export class RolePermission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'role_id', type: 'uuid' })
  roleId: string;

  @ManyToOne(() => Role, (role) => role.permissions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'role_id' })
  role: Role;

  /**
   * Module key — must match one of the PV_MODULES constants
   * e.g. 'user_profile', 'scheduler_portal', 'mobile_client_portal'
   */
  @Column({ type: 'varchar', length: 60 })
  module: string;

  /** Can see this module in navigation/menu */
  @Column({ name: 'can_navigate', type: 'boolean', default: false })
  canNavigate: boolean;

  /** Can view/read data in this module */
  @Column({ name: 'can_read', type: 'boolean', default: false })
  canRead: boolean;

  /** Can create new records */
  @Column({ name: 'can_create', type: 'boolean', default: false })
  canCreate: boolean;

  /** Can update existing records */
  @Column({ name: 'can_update', type: 'boolean', default: false })
  canUpdate: boolean;

  /** Can delete records */
  @Column({ name: 'can_delete', type: 'boolean', default: false })
  canDelete: boolean;

  /**
   * Scope restriction flag.
   * If true, user can only access records they own (e.g., their own appointments).
   * Each module must implement ownership filtering in its repository/service layer.
   */
  @Column({ name: 'is_restricted', type: 'boolean', default: false })
  isRestricted: boolean;
}

// ────────────────────────────────────────────────────────────────────────────
// Permission Helper Types & Functions
// ────────────────────────────────────────────────────────────────────────────

/** Permission actions for checking access */
export type PermissionAction = 'navigate' | 'read' | 'create' | 'update' | 'delete';

/**
 * Legacy 7-level enum for backward compatibility with UI
 * The UI still uses this familiar model, but the backend stores flexible CRUD flags
 */
export type LegacyAccessLevel =
  | 'none'
  | 'restricted'
  | 'navigate'
  | 'read'
  | 'create'
  | 'write'
  | 'full';
export const LEGACY_ACCESS_LEVELS: LegacyAccessLevel[] = [
  'none',
  'restricted',
  'navigate',
  'read',
  'create',
  'write',
  'full',
];

/**
 * Convert CRUD flags to legacy level for UI display
 * Priority: full > write > create > restricted > read > navigate > none
 */
export function flagsToLegacyLevel(perm: Partial<RolePermission>): LegacyAccessLevel {
  if (perm.canDelete) return 'full';
  if (perm.canUpdate) return 'write';
  if (perm.canCreate) return 'create';
  if (perm.canRead && perm.isRestricted) return 'restricted';
  if (perm.canRead) return 'read';
  if (perm.canNavigate) return 'navigate';
  return 'none';
}

/**
 * Convert legacy level to CRUD flags for database storage
 * Mapping:
 *  none       → all false
 *  restricted → navigate + read + is_restricted
 *  navigate   → navigate only
 *  read       → navigate + read
 *  create     → navigate + read + create
 *  write      → navigate + read + create + update
 *  full       → all permissions (including delete)
 */
export function legacyLevelToFlags(level: LegacyAccessLevel): Partial<RolePermission> {
  switch (level) {
    case 'none':
      return {
        canNavigate: false,
        canRead: false,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isRestricted: false,
      };
    case 'restricted':
      return {
        canNavigate: true,
        canRead: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isRestricted: true,
      };
    case 'navigate':
      return {
        canNavigate: true,
        canRead: false,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isRestricted: false,
      };
    case 'read':
      return {
        canNavigate: true,
        canRead: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isRestricted: false,
      };
    case 'create':
      return {
        canNavigate: true,
        canRead: true,
        canCreate: true,
        canUpdate: false,
        canDelete: false,
        isRestricted: false,
      };
    case 'write':
      return {
        canNavigate: true,
        canRead: true,
        canCreate: true,
        canUpdate: true,
        canDelete: false,
        isRestricted: false,
      };
    case 'full':
      return {
        canNavigate: true,
        canRead: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        isRestricted: false,
      };
  }
}
