import { ClsStore } from 'nestjs-cls';

/**
 * Typed CLS store for request-scoped context values.
 * Extends ClsStore to satisfy nestjs-cls type constraints.
 * Used with ClsService<AppClsStore> to provide type safety.
 */
export interface AppClsStore extends ClsStore {
  ipAddress?: string;
  userAgent?: string;
}
