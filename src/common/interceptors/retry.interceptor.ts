import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  HttpException,
  Logger,
} from '@nestjs/common';
import { Observable, throwError, timer } from 'rxjs';
import { catchError, mergeMap, retryWhen, scan } from 'rxjs/operators';

interface NetworkError extends Error {
  code?: string;
}

/**
 * ✅ RETRY INTERCEPTOR (Azure Best Practice #2)
 *
 * Automatically retries failed requests with exponential backoff
 * - Retry on transient errors (5xx, 408, 429)
 * - Exponential backoff: 1s, 2s, 4s
 * - Max 3 retry attempts
 */
@Injectable()
export class RetryInterceptor implements NestInterceptor {
  private readonly logger = new Logger(RetryInterceptor.name);
  private readonly maxRetries = 3;

  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    // Track actual retry count so the catchError log is accurate.
    let actualRetries = 0;

    return next.handle().pipe(
      retryWhen((errors: Observable<Error>) =>
        errors.pipe(
          scan((retryCount: number, error: Error) => {
            // Check if error is retryable
            if (this.isRetryableError(error) && retryCount < this.maxRetries) {
              const delayMs = Math.pow(2, retryCount) * 1000; // Exponential backoff
              actualRetries = retryCount + 1;
              this.logger.warn(
                `Retry attempt ${retryCount + 1}/${this.maxRetries} after ${delayMs}ms delay. Error: ${error.message}`,
              );
              return retryCount + 1;
            }
            // Max retries reached or non-retryable error — propagate immediately
            throw error;
          }, 0),
          mergeMap((retryCount: number) => {
            const delayMs = Math.pow(2, retryCount - 1) * 1000;
            return timer(delayMs);
          }),
        ),
      ),
      catchError((error: Error) => {
        if (actualRetries > 0) {
          this.logger.error(`Request failed after ${actualRetries} retries: ${error.message}`);
        }
        // Non-retryable errors (4xx etc.) are passed through silently here —
        // GlobalExceptionFilter is responsible for logging those.
        return throwError(() => error);
      }),
    );
  }

  /**
   * Determines if an error is retryable (transient failure)
   */
  private isRetryableError(error: Error): boolean {
    // Retry on HTTP status codes that indicate transient failures
    const retryableStatuses = [
      408, // Request Timeout
      429, // Too Many Requests (rate limiting)
      500, // Internal Server Error
      502, // Bad Gateway
      503, // Service Unavailable
      504, // Gateway Timeout
    ];

    if (error instanceof HttpException) {
      return retryableStatuses.includes(error.getStatus());
    }

    // Retry on network errors
    const networkError = error as NetworkError;
    if (networkError.code === 'ECONNRESET' || networkError.code === 'ETIMEDOUT') {
      return true;
    }

    return false;
  }
}
