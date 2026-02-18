import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface Response<T> {
  data: T;
}

/**
 * Transform interceptor wraps responses in { data } envelope
 * Skips transformation for already-wrapped paginated responses
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, Response<T>> {
  intercept(_context: ExecutionContext, next: CallHandler<T>): Observable<Response<T>> {
    return next.handle().pipe(
      map((data: T) => {
        // Skip transformation if already has data/meta (paginated response)
        if (data && typeof data === 'object' && 'data' in data && 'meta' in data) {
          return data as unknown as Response<T>;
        }

        return { data };
      }),
    );
  }
}
