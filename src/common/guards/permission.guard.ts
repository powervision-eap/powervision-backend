import { Injectable, CanActivate, ExecutionContext, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesService } from '@/modules/roles/roles.service';
import {
  PERMISSION_KEY,
  PermissionRequirement,
} from '@/common/decorators/require-permission.decorator';
import { ALLOW_OWN_ACCOUNT_KEY } from '@/common/decorators/allow-own-account.decorator';

@Injectable()
export class PermissionGuard implements CanActivate {
  private readonly logger = new Logger(PermissionGuard.name);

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

    const request = context.switchToHttp().getRequest<{
      user?: {
        roleId: string;
        id: string;
        role?: string;
        adminAccess?: boolean;
        accountId?: string | null;
      };
      params?: { id?: string };
    }>();
    const { user } = request;

    if (!user) {
      return false; // Unauthenticated user
    }

    // Bypass for users with adminAccess flag — they always have access even if permission records are misconfigured
    if (user.adminAccess === true) {
      return true;
    }

    // @AllowOwnAccount bypass: POC/employee users can access their own account
    // endpoints even without the full module permission (e.g. account_management:read).
    const allowOwnAccount = this.reflector.getAllAndOverride<boolean>(ALLOW_OWN_ACCOUNT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (allowOwnAccount && user.accountId) {
      // Fastify stores route params on the raw request object
      const params = (request as Record<string, unknown>).params as
        | Record<string, string>
        | undefined;
      const routeAccountId = params?.id;
      this.logger.debug(
        `[AllowOwnAccount] user.accountId=${user.accountId} routeParam=${routeAccountId} match=${routeAccountId === user.accountId}`,
      );
      if (routeAccountId && routeAccountId === user.accountId) {
        return true;
      }
    }

    // All active users must have a roleId (backfill migration ran in Sprint 3 Step 4).
    // Deny access immediately rather than falling back to role-name checks which
    // could grant unintended access to stale/misconfigured accounts.
    // See: RBAC fix plan Phase 7 (GAP-17) — legacy fallback removed.
    if (!user.roleId) {
      this.logger.warn(
        `[PermissionGuard] User ${user.id} (role: ${user.role}) has no roleId — access denied to ${requirement.module}:${requirement.action}`,
      );
      return false;
    }

    // Check if the user's role has the required permission
    const canAccess = await this.rolesService.can(
      user.roleId,
      requirement.module,
      requirement.action,
    );
    if (!canAccess) {
      this.logger.warn(
        `[PermissionGuard] User ${user.id} (roleId ${user.roleId}) denied ${requirement.action} on ${requirement.module}`,
      );
    }
    return canAccess;
  }
}
