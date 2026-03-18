/**
 * @deprecated RolesGuard has been removed from the global APP_GUARD chain.
 * Access control is now fully DB-driven via PermissionGuard + @RequirePermission().
 * This file is kept to avoid breaking any lingering imports but should not be
 * used in new code. Remove in the cleanup sprint tracked by POW-209.
 */
import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '@/common/decorators/roles.decorator';

/**
 * @deprecated Role-based access control guard — no longer wired into the global
 * APP_GUARD chain. Access control is now fully DB-driven via PermissionGuard +
 * @RequirePermission(). This guard only evaluates the static @Roles() decorator
 * and has no knowledge of the role_permissions table.
 * Scheduled for deletion in POW-209 (cleanup sprint).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<{ user?: { role: string; adminAccess?: boolean } }>();
    const { user } = request;

    if (!user) {
      return false;
    }

    // Case-insensitive comparison for backward compatibility during migration
    const userRole = user.role?.toLowerCase().trim();
    const normalizedRoles = requiredRoles.map((r) => r.toLowerCase().trim());

    // Users with adminAccess flag (Super_Admin, etc.) have unrestricted access
    if (user.adminAccess === true) {
      return true;
    }

    return normalizedRoles.includes(userRole);
  }
}
