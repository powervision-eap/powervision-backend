import { SetMetadata } from '@nestjs/common';
import { PermissionAction } from '@/database/entities/role-permission.entity';

export const PERMISSION_KEY = 'permission';

export interface PermissionRequirement {
  module: string;
  action: PermissionAction;
}

/**
 * Route-level permission decorator.
 * Usage: @RequirePermission('scheduler_portal', 'write')
 *
 * Enforces that the authenticated user's role has the specified action permission
 * on the specified module.
 */
export const RequirePermission = (module: string, action: PermissionAction) =>
  SetMetadata(PERMISSION_KEY, { module, action } as PermissionRequirement);
