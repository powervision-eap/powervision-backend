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

  intercept(_context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      retryWhen((errors) =>
        errors.pipe(
          scan((retryCount, error) => {
            // Check if error is retryable
            if (this.isRetryableError(error) && retryCount < this.maxRetries) {
              const delayMs = Math.pow(2, retryCount) * 1000; // Exponential backoff
              this.logger.warn(
                `Retry attempt ${retryCount + 1}/${this.maxRetries} after ${delayMs}ms delay. Error: ${error.message}`,
              );
              return retryCount + 1;
            }
            // Max retries reached or non-retryable error
            throw error;
          }, 0),
          mergeMap((retryCount) => {
            const delayMs = Math.pow(2, retryCount - 1) * 1000;
            return timer(delayMs);
          }),
        ),
      ),
      catchError((error) => {
        this.logger.error(`Request failed after ${this.maxRetries} retries: ${error.message}`);
        return throwError(() => error);
      }),
    );
  }

  /**
   * Determines if an error is retryable (transient failure)
   */
  private isRetryableError(error: any): boolean {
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
    if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
      return true;
    }

    return false;
  }
}
