import { RetryInterceptor } from './retry.interceptor';
import { ExecutionContext, CallHandler, HttpException, HttpStatus } from '@nestjs/common';
import { Observable, of, throwError } from 'rxjs';

// Mock timer to eliminate real delays in tests
jest.mock('rxjs', () => {
  const actual = jest.requireActual('rxjs');
  return {
    ...actual,
    timer: () => actual.of(0),
  };
});

describe('RetryInterceptor', () => {
  let interceptor: RetryInterceptor;
  let mockContext: ExecutionContext;

  beforeEach(() => {
    interceptor = new RetryInterceptor();
    mockContext = {} as ExecutionContext;
  });

  it('should be defined', () => {
    expect(interceptor).toBeDefined();
  });

  it('should pass through successful requests', (done) => {
    const handler: CallHandler = { handle: () => of({ data: 'success' }) };

    interceptor.intercept(mockContext, handler).subscribe({
      next: (result) => {
        expect(result).toEqual({ data: 'success' });
        done();
      },
    });
  });

  it('should not retry non-retryable errors (400 Bad Request)', (done) => {
    const error = new HttpException('Bad Request', HttpStatus.BAD_REQUEST);
    const handler: CallHandler = { handle: () => throwError(() => error) };

    interceptor.intercept(mockContext, handler).subscribe({
      error: (err) => {
        expect(err).toBe(error);
        done();
      },
    });
  });

  it('should not retry 404 errors', (done) => {
    const error = new HttpException('Not Found', HttpStatus.NOT_FOUND);
    const handler: CallHandler = { handle: () => throwError(() => error) };

    interceptor.intercept(mockContext, handler).subscribe({
      error: (err) => {
        expect(err).toBe(error);
        done();
      },
    });
  });

  it('should not retry non-HTTP errors without retryable code', (done) => {
    const error = new Error('Random error');
    const handler: CallHandler = { handle: () => throwError(() => error) };

    interceptor.intercept(mockContext, handler).subscribe({
      error: (err) => {
        expect(err).toBe(error);
        done();
      },
    });
  });

  // retryWhen re-subscribes to the source Observable, so we use Observable
  // constructor with a subscription counter to simulate recovery on retry.

  it('should retry on ECONNRESET errors and recover', (done) => {
    const error = Object.assign(new Error('Connection reset'), { code: 'ECONNRESET' });
    let subscriptions = 0;
    const source$ = new Observable((subscriber) => {
      subscriptions++;
      if (subscriptions <= 1) {
        subscriber.error(error);
      } else {
        subscriber.next({ data: 'recovered' });
        subscriber.complete();
      }
    });
    const handler: CallHandler = { handle: () => source$ };

    interceptor.intercept(mockContext, handler).subscribe({
      next: (result) => {
        expect(result).toEqual({ data: 'recovered' });
        expect(subscriptions).toBe(2);
        done();
      },
    });
  });

  it('should retry on ETIMEDOUT errors and recover', (done) => {
    const error = Object.assign(new Error('Timed out'), { code: 'ETIMEDOUT' });
    let subscriptions = 0;
    const source$ = new Observable((subscriber) => {
      subscriptions++;
      if (subscriptions <= 1) {
        subscriber.error(error);
      } else {
        subscriber.next({ data: 'recovered' });
        subscriber.complete();
      }
    });
    const handler: CallHandler = { handle: () => source$ };

    interceptor.intercept(mockContext, handler).subscribe({
      next: (result) => {
        expect(result).toEqual({ data: 'recovered' });
        expect(subscriptions).toBe(2);
        done();
      },
    });
  });

  it('should retry on 500 Internal Server Error', (done) => {
    let subscriptions = 0;
    const source$ = new Observable((subscriber) => {
      subscriptions++;
      if (subscriptions <= 1) {
        subscriber.error(new HttpException('Server Error', HttpStatus.INTERNAL_SERVER_ERROR));
      } else {
        subscriber.next({ data: 'recovered' });
        subscriber.complete();
      }
    });
    const handler: CallHandler = { handle: () => source$ };

    interceptor.intercept(mockContext, handler).subscribe({
      next: (result) => {
        expect(result).toEqual({ data: 'recovered' });
        expect(subscriptions).toBe(2);
        done();
      },
    });
  });

  it('should retry on 503 Service Unavailable', (done) => {
    let subscriptions = 0;
    const source$ = new Observable((subscriber) => {
      subscriptions++;
      if (subscriptions <= 1) {
        subscriber.error(new HttpException('Service Unavailable', HttpStatus.SERVICE_UNAVAILABLE));
      } else {
        subscriber.next({ data: 'recovered' });
        subscriber.complete();
      }
    });
    const handler: CallHandler = { handle: () => source$ };

    interceptor.intercept(mockContext, handler).subscribe({
      next: (result) => {
        expect(result).toEqual({ data: 'recovered' });
        expect(subscriptions).toBe(2);
        done();
      },
    });
  });

  it('should retry on 429 Too Many Requests', (done) => {
    let subscriptions = 0;
    const source$ = new Observable((subscriber) => {
      subscriptions++;
      if (subscriptions <= 1) {
        subscriber.error(new HttpException('Too Many Requests', HttpStatus.TOO_MANY_REQUESTS));
      } else {
        subscriber.next({ data: 'recovered' });
        subscriber.complete();
      }
    });
    const handler: CallHandler = { handle: () => source$ };

    interceptor.intercept(mockContext, handler).subscribe({
      next: (result) => {
        expect(result).toEqual({ data: 'recovered' });
        expect(subscriptions).toBe(2);
        done();
      },
    });
  });

  it('should fail after max retries for persistent retryable errors', (done) => {
    const error = new HttpException('Server Error', HttpStatus.INTERNAL_SERVER_ERROR);
    const handler: CallHandler = { handle: () => throwError(() => error) };

    interceptor.intercept(mockContext, handler).subscribe({
      error: (err) => {
        expect(err).toBeInstanceOf(HttpException);
        expect((err as HttpException).getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
        done();
      },
    });
  });
});
