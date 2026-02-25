import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesService } from '@/modules/roles/roles.service';
import {
  PERMISSION_KEY,
  PermissionRequirement,
} from '@/common/decorators/require-permission.decorator';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private rolesService: RolesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirement = this.reflector.getAllAndOverride<PermissionRequirement>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requirement) {
      return true; // No @RequirePermission metadata = open route
    }

    const request = context
      .switchToHttp()
      .getRequest<{
        user?: { roleId: string; id: string; role?: string; adminAccess?: boolean };
      }>();
    const { user } = request;

    if (!user) {
      return false; // Unauthenticated user
    }

    // Bypass for users with adminAccess flag — they always have access even if permission records are misconfigured
    if (user.adminAccess === true) {
      return true;
    }

    // TODO: Remove this fallback in Sprint 3 after Step 4 (backfill migration) runs in prod
    // See RBAC fix plan Phase 5 — legacy users without roleId
    // Legacy user without roleId: fall back to role name check for backward compatibility
    if (!user.roleId) {
      const adminRoles = [
        'Super_Admin',
        'InformationSystems_Admin',
        'AccountManagement_Admin',
        'SystemsMaintenance_Admin',
      ];
      const isLegacyAdmin = adminRoles.includes(user.role ?? '');
      if (!isLegacyAdmin) {
        console.warn(
          `[PermissionGuard] Legacy user ${user.id} with role ${user.role} denied access to ${requirement.module}:${requirement.action}`,
        );
      } else {
        console.warn(
          `[PermissionGuard] Legacy user ${user.id} granted access via role name "${user.role}" (no roleId). TODO: Run backfill migration.`,
        );
      }
      return isLegacyAdmin;
    }

    // Check if the user's role has the required permission
    const canAccess = await this.rolesService.can(
      user.roleId,
      requirement.module,
      requirement.action,
    );
    if (!canAccess) {
      console.warn(
        `[PermissionGuard] User ${user.id} (roleId ${user.roleId}) denied ${requirement.action} on ${requirement.module}`,
      );
    }
    return canAccess;
  }
}
