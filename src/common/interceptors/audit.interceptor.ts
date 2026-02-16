import { SetMetadata } from '@nestjs/common';

export const AUDIT_LOG_KEY = 'audit_log';

/**
 * Decorator to mark endpoints for audit logging
 * @example
 * @AuditLog('user', 'CREATE')
 * @Post('users')
 * create() { ... }
 */
export const AuditLog = (entityType: string, action: string) =>
  SetMetadata(AUDIT_LOG_KEY, { entityType, action });

/**
 * Note: Actual audit logging is done explicitly via AuditService.log()
 * in service methods for precise control. This decorator is for future
 * interceptor-based automatic audit logging if needed.
 */
