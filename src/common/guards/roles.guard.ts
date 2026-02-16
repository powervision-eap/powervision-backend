import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '@/common/decorators';

/**
 * Role-based access control guard
 * Checks if user's role matches required roles from @Roles() decorator
 * Works with both static role strings and dynamic RBAC (role_permissions table)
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

    const request = context.switchToHttp().getRequest<{ user?: { role: string } }>();
    const { user } = request;

    if (!user) {
      return false;
    }

    // super_admin always has access
    if (user.role === 'super_admin') {
      return true;
    }

    return requiredRoles.includes(user.role);
  }
}
