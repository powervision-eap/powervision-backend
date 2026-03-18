/**
 * @deprecated The @Roles() decorator and RolesGuard are no longer part of the
 * global guard chain. Use @RequirePermission() with PermissionGuard (globally
 * registered) for all access control. This file is kept for backward compatibility
 * and should be removed in the cleanup sprint tracked by POW-209.
 */
import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * Restrict endpoint access to specific roles
 * @example
 * @Roles('admin', 'manager')
 * @Get('users')
 * findAll() { ... }
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
