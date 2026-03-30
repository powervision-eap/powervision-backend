import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { DataSource } from 'typeorm';
import { Role } from '@/database/entities';

/**
 * PermissionsVersionInterceptor
 *
 * Emits `X-Permissions-Version` on every authenticated response when the DB
 * permissionsVersion for the user's role is newer than the version embedded in
 * their JWT (set at login time by issueTokens()).
 *
 * Frontend (api.ts response interceptor) reads this header and calls
 * `checkPermissionsVersion()` on the auth store, which triggers a reload of
 * the user's permission map so the UI reflects the latest RBAC changes without
 * requiring a full re-login.
 *
 * Performance: uses a per-instance in-memory cache (1 min TTL) to avoid a DB
 * hit on every single request for the same role.
 */
@Injectable()
export class PermissionsVersionInterceptor implements NestInterceptor {
  /** Simple in-process cache: roleId → { dbVersionMs, expiresAt } */
  private readonly versionCache = new Map<string, { dbVersionMs: number; expiresAt: number }>();
  private readonly CACHE_TTL_MS = 60 * 1_000; // 1 minute

  constructor(private readonly dataSource: DataSource) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const httpCtx = context.switchToHttp();
    const request = httpCtx.getRequest<{
      user?: { roleId?: string; permissionsVersion?: number };
    }>();

    const user = request?.user;
    // Only act on authenticated HTTP requests with a valid JWT that contains
    // both roleId and permissionsVersion.
    if (
      !user?.roleId ||
      user.permissionsVersion === undefined ||
      user.permissionsVersion === null
    ) {
      return next.handle();
    }

    const { roleId, permissionsVersion: jwtVersionMs } = user;

    // Use mergeMap so every response emission is independently processed —
    // the async DB/cache lookup is properly awaited before the response value
    // flows to downstream interceptors, guaranteeing setHeader() is called
    // before the HTTP response is finalised. (switchMap would be semantically
    // wrong here: its "cancel previous" semantics are misleading for HTTP
    // responses and would break SSE/streaming handlers that emit multiple values.)
    return next.handle().pipe(
      mergeMap(async (data: unknown) => {
        try {
          const dbVersionMs = await this.getDbVersion(roleId);
          if (dbVersionMs > jwtVersionMs) {
            const response = httpCtx.getResponse<{
              setHeader: (name: string, value: string) => void;
              headersSent?: boolean;
            }>();
            if (!response.headersSent) {
              response.setHeader('X-Permissions-Version', String(dbVersionMs));
            }
          }
        } catch {
          // Non-critical — swallow to avoid masking the primary response
        }
        return data;
      }),
    );
  }

  /** Returns the role's permissionsVersion (ms epoch) from cache or DB. */
  private async getDbVersion(roleId: string): Promise<number> {
    const cached = this.versionCache.get(roleId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.dbVersionMs;
    }

    const role = await this.dataSource.getRepository(Role).findOne({
      where: { id: roleId },
      select: ['permissionsVersion'],
    });

    if (!role) {
      // Role not found — return 0 so we never emit the header unnecessarily
      return 0;
    }

    const dbVersionMs = role.permissionsVersion.getTime();
    this.versionCache.set(roleId, {
      dbVersionMs,
      expiresAt: Date.now() + this.CACHE_TTL_MS,
    });
    return dbVersionMs;
  }
}
