import { Entity, Column, OneToMany } from 'typeorm';
import { BaseEntity } from './base.entity';
import { RolePermission } from './role-permission.entity';

/**
 * Role entity - Dynamic RBAC roles
 * Single Responsibility: Defines named roles with system protection flag
 *
 * Platform access flags control which surface area the role can log into:
 *   adminAccess  → can access the system administration panel
 *   cmsAccess    → can log into the CMS web portal
 *   mobileAccess → can log into the mobile app
 */
@Entity('roles')
export class Role extends BaseEntity {
  @Column({ type: 'varchar', length: 50, unique: true })
  name: string;

  @Column({ name: 'display_name', type: 'varchar', length: 100 })
  displayName: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem: boolean; // Protect built-in roles from deletion

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  // ── Platform access flags (match PV Account Matrix columns 6-8) ────────────

  /** Can access the administration panel (col 6 in matrix) */
  @Column({ name: 'admin_access', type: 'boolean', default: false })
  adminAccess: boolean;

  /** Can log into the CMS web portal (col 7 in matrix) */
  @Column({ name: 'cms_access', type: 'boolean', default: true })
  cmsAccess: boolean;

  /** Can log into the mobile application (col 8 in matrix) */
  @Column({ name: 'mobile_access', type: 'boolean', default: false })
  mobileAccess: boolean;

  /** Timestamp for permission cache invalidation */
  @Column({ name: 'permissions_version', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  permissionsVersion: Date;

  @OneToMany(() => RolePermission, (rp) => rp.role)
  permissions: RolePermission[];
}
