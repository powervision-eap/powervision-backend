import { SetMetadata } from '@nestjs/common';

/**
 * Marks an account-scoped endpoint as accessible to POC/employee users
 * viewing their own account (user.accountId === route :id param).
 *
 * When present alongside @RequirePermission, the PermissionGuard will
 * bypass the permission check if the user's JWT accountId matches the
 * route's :id parameter.
 *
 * Usage:
 *   @Get(':id')
 *   @RequirePermission('account_management', 'read')
 *   @AllowOwnAccount()
 *   findOne(@Param('id') id: string) { ... }
 */
export const ALLOW_OWN_ACCOUNT_KEY = 'allowOwnAccount';
export const AllowOwnAccount = () => SetMetadata(ALLOW_OWN_ACCOUNT_KEY, true);
