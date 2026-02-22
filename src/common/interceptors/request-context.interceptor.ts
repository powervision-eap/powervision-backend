import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { ClsService } from 'nestjs-cls';
import { AppClsStore } from '@/common/cls';
import { resolveIp } from '@/common/utils';

/**
 * Global interceptor that captures IP address and User-Agent from each incoming
 * HTTP request and stores them in the CLS (Continuation-Local Storage) context.
 *
 * This allows AuditService to access these values without requiring every service
 * to pass them through method signatures.
 *
 * The CLS context is established by ClsModule middleware before this interceptor runs.
 */
@Injectable()
export class RequestContextInterceptor implements NestInterceptor {
  constructor(private readonly cls: ClsService<AppClsStore>) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() === 'http') {
      const request = context.switchToHttp().getRequest<{
        headers: Record<string, string | string[] | undefined>;
        ip: string;
      }>();

      const xffHeader = request.headers['x-forwarded-for'];
      const xff = Array.isArray(xffHeader) ? xffHeader[0] : xffHeader;
      const ip = resolveIp(xff, request.ip);

      const uaHeader = request.headers['user-agent'];
      const userAgent = Array.isArray(uaHeader) ? uaHeader[0] : uaHeader;

      this.cls.set('ipAddress', ip);
      this.cls.set('userAgent', userAgent);
    }

    return next.handle();
  }
}
